package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.OrderRequest;
import com.restaurant.DoAnChuyenNganh.dto.TableQrDto.*;
import com.restaurant.DoAnChuyenNganh.entity.DiningTable;
import com.restaurant.DoAnChuyenNganh.entity.Order;
import com.restaurant.DoAnChuyenNganh.entity.TableQrSession;
import com.restaurant.DoAnChuyenNganh.entity.TableQrSubmission;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import com.restaurant.DoAnChuyenNganh.entity.enums.TableStatus;
import com.restaurant.DoAnChuyenNganh.repository.DiningTableRepository;
import com.restaurant.DoAnChuyenNganh.repository.OrderRepository;
import com.restaurant.DoAnChuyenNganh.repository.TableQrSessionRepository;
import com.restaurant.DoAnChuyenNganh.repository.TableQrSubmissionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import java.util.UUID;

@Service
public class TableQrService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int ACTIVE_MARKER = 1;
    private static final int SESSION_HOURS = 2;
    private final DiningTableRepository tables;
    private final OrderRepository orders;
    private final TableQrSessionRepository sessions;
    private final TableQrSubmissionRepository submissions;
    private final OrderService orderService;
    private final PasswordEncoder passwords;

    public TableQrService(DiningTableRepository tables, OrderRepository orders, TableQrSessionRepository sessions,
                          TableQrSubmissionRepository submissions, OrderService orderService, PasswordEncoder passwords) {
        this.tables = tables;
        this.orders = orders;
        this.sessions = sessions;
        this.submissions = submissions;
        this.orderService = orderService;
        this.passwords = passwords;
    }

    @Transactional(readOnly = true)
    public OperatorSession getOperatorSession(Integer tableId) {
        DiningTable table = requireTable(tableId);
        var session = sessions.findByTableIdAndActiveMarker(tableId, ACTIVE_MARKER).orElse(null);
        return operatorView(table, session, null, LocalDateTime.now(ZONE));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public OperatorSession activate(Integer tableId) {
        DiningTable table = lockTable(tableId);
        Order order = getActiveOrder(tableId);
        requireServingTable(table, order);
        LocalDateTime now = LocalDateTime.now(ZONE);
        var previous = sessions.findByTableIdAndActiveMarker(tableId, ACTIVE_MARKER).orElse(null);
        if (previous != null) {
            if (previous.isActive(now)) throw rejected(HttpStatus.CONFLICT, "Bàn đang có phiên QR hoạt động.");
            previous.close();
            sessions.flush();
        }
        String pin = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        var session = sessions.save(new TableQrSession(tableId, UUID.randomUUID().toString(),
                passwords.encode(pin), now.plusHours(SESSION_HOURS), order == null ? null : order.getId()));
        return operatorView(table, session, pin, now);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void close(Integer tableId, UUID token) {
        lockTable(tableId);
        var session = sessions.findByPublicToken(token.toString()).orElseThrow(TableQrService::notFound);
        if (!session.getTableId().equals(tableId)) throw notFound();
        session.close();
    }

    @Transactional(readOnly = true)
    public PublicSession getPublicSession(UUID token) {
        var session = requireSession(token);
        var table = requireTable(session.getTableId());
        return publicView(table, session, LocalDateTime.now(ZONE));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = PinRejected.class)
    public PublicSession verify(UUID token, String pin) {
        var table = lockSessionTable(token);
        var session = requireSession(token);
        var publicSession = requireActive(table, session);
        requireServingTable(table, getActiveOrder(table.getId()));
        checkPin(session, pin);
        return publicSession;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, noRollbackFor = PinRejected.class)
    public CartResult submit(UUID token, CartRequest request) {
        if (request.requestKey() == null) throw rejected(HttpStatus.BAD_REQUEST, "Thiếu mã yêu cầu gọi món.");
        var quantities = validQuantities(request.items());
        var table = lockSessionTable(token);
        var session = requireSession(token);
        requireActive(table, session);
        Order order = getActiveOrder(table.getId());
        requireServingTable(table, order);
        if (session.getOrderId() != null && (order == null || !session.getOrderId().equals(order.getId()))) {
            throw rejected(HttpStatus.GONE, "Đơn của phiên QR đã kết thúc.");
        }
        checkPin(session, request.pin());

        String requestKey = request.requestKey().toString();
        String hash = payloadHash(quantities);
        var prior = submissions.findBySessionIdAndRequestKey(session.getId(), requestKey).orElse(null);
        if (prior != null) {
            if (!prior.getPayloadHash().equals(hash)) throw rejected(HttpStatus.CONFLICT, "Mã yêu cầu này đã dùng cho giỏ khác.");
            return result(prior);
        }
        var items = quantities.entrySet().stream().map(entry -> {
            var item = new OrderRequest.ItemRequest();
            item.setProductId(entry.getKey());
            item.setQuantity(entry.getValue());
            return item;
        }).toList();
        Order updated = orderService.addTableQrItems(table, order, items);
        session.setOrderId(updated.getId());
        int count = quantities.values().stream().mapToInt(Integer::intValue).sum();
        return result(submissions.save(new TableQrSubmission(session.getId(), requestKey, hash,
                updated.getId(), count, updated.getTotalPrice())));
    }

    private void checkPin(TableQrSession session, String pin) {
        session.refreshLimitWindow(LocalDateTime.now(ZONE));
        if (session.getAttempts() >= 30 || session.getFailedAttempts() >= 6) {
            throw new PinRejected(HttpStatus.TOO_MANY_REQUESTS, "Thử lại sau một phút.");
        }
        boolean correct = pin != null && pin.matches("[0-9]{6}") && passwords.matches(pin, session.getPinHash());
        session.recordAttempt(correct);
        if (!correct) throw new PinRejected(HttpStatus.FORBIDDEN, "Mã xác nhận tại bàn không đúng.");
    }

    private Order getActiveOrder(Integer tableId) {
        return orders.findFirstByDiningTableIdAndStatusIn(tableId, OrderService.ACTIVE_STATUSES).orElse(null);
    }

    private void requireServingTable(DiningTable table, Order order) {
        boolean allowed = table.getStatus() == TableStatus.AVAILABLE && order == null
                || table.getStatus() == TableStatus.OCCUPIED && order != null
                && order.getOrderType() == OrderType.DINE_IN && !order.isPaid();
        if (!allowed) throw rejected(HttpStatus.CONFLICT, "Bàn chưa sẵn sàng. Hãy check-in khách hoặc kiểm tra đơn đang phục vụ.");
    }

    private PublicSession requireActive(DiningTable table, TableQrSession session) {
        var state = publicView(table, session, LocalDateTime.now(ZONE));
        if (!"ACTIVE".equals(state.state())) throw rejected(HttpStatus.GONE, "Phiên gọi món đã hết hạn hoặc kết thúc.");
        return state;
    }

    private PublicSession publicView(DiningTable table, TableQrSession session, LocalDateTime now) {
        return new PublicSession(table.getName(), state(table, session, now), expiresAt(session));
    }

    private OperatorSession operatorView(DiningTable table, TableQrSession session, String pin, LocalDateTime now) {
        String state = state(table, session, now);
        return new OperatorSession(table.getName(), state,
                "ACTIVE".equals(state) ? session.getPublicToken() : null, expiresAt(session), pin);
    }

    private String state(DiningTable table, TableQrSession session, LocalDateTime now) {
        if (table.getStatus() == TableStatus.RESERVED) return "RESERVED";
        if (session == null) return "INACTIVE";
        if (session.getActiveMarker() == null) return "CLOSED";
        return session.isActive(now) ? "ACTIVE" : "EXPIRED";
    }

    private OffsetDateTime expiresAt(TableQrSession session) {
        return session == null ? null : session.getExpiresAt().atZone(ZONE).toOffsetDateTime();
    }

    private DiningTable requireTable(Integer id) {
        return tables.findById(id).orElseThrow(TableQrService::notFound);
    }

    private DiningTable lockTable(Integer id) {
        return tables.findLockedById(id).orElseThrow(TableQrService::notFound);
    }

    private DiningTable lockSessionTable(UUID token) {
        return lockTable(sessions.findTableId(token.toString()).orElseThrow(TableQrService::notFound));
    }

    private TableQrSession requireSession(UUID token) {
        return sessions.findByPublicToken(token.toString()).orElseThrow(TableQrService::notFound);
    }

    private static TreeMap<Integer, Integer> validQuantities(List<OrderRequest.ItemRequest> items) {
        if (items == null || items.isEmpty() || items.size() > 50) {
            throw rejected(HttpStatus.BAD_REQUEST, "Chọn từ 1 đến 50 dòng món.");
        }
        var quantities = new TreeMap<Integer, Integer>();
        for (var item : items) {
            if (item == null || item.getProductId() == null || item.getProductId() < 1 || item.getQuantity() == null
                    || item.getQuantity() < 1 || item.getQuantity() > 99
                    || quantities.merge(item.getProductId(), item.getQuantity(), Integer::sum) > 99) {
                throw rejected(HttpStatus.BAD_REQUEST, "Số lượng mỗi món phải từ 1 đến 99.");
            }
        }
        return quantities;
    }

    private static String payloadHash(TreeMap<Integer, Integer> quantities) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(quantities.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static CartResult result(TableQrSubmission submission) {
        return new CartResult(submission.getOrderId(), submission.getAddedQuantity(), submission.getOrderTotal());
    }

    private static ResponseStatusException notFound() {
        return rejected(HttpStatus.NOT_FOUND, "Không tìm thấy bàn hoặc phiên QR.");
    }

    private static ResponseStatusException rejected(HttpStatus status, String reason) {
        return new ResponseStatusException(status, reason);
    }

    private static final class PinRejected extends ResponseStatusException {
        private PinRejected(HttpStatus status, String reason) {
            super(status, reason);
        }
    }
}
