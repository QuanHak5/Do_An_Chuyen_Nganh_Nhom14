package com.restaurant.DoAnChuyenNganh.service;

import com.restaurant.DoAnChuyenNganh.dto.RevenueReport;
import com.restaurant.DoAnChuyenNganh.dto.RevenueReport.*;
import com.restaurant.DoAnChuyenNganh.entity.PaymentTransaction;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import com.restaurant.DoAnChuyenNganh.repository.RevenueReportRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class RevenueReportService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final PaymentTransaction.Status SUCCESS = PaymentTransaction.Status.SUCCESS;
    private static final EnumSet<OrderStatus> PROCESSING = EnumSet.of(
            OrderStatus.PENDING, OrderStatus.COOKING, OrderStatus.SERVED, OrderStatus.DELIVERING);
    private static final LocalDate MIN_DATE = LocalDate.of(1000, 1, 1);
    private static final LocalDate MAX_DATE = LocalDate.of(9999, 12, 30);

    private final RevenueReportRepository repository;

    public RevenueReportService(RevenueReportRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public RevenueReport report(LocalDate from, LocalDate to, Granularity granularity) {
        if (from == null && to == null) {
            to = LocalDate.now(ZONE);
            from = to.minusDays(6);
        }
        if (from == null || to == null || from.isAfter(to) || from.isBefore(MIN_DATE) || to.isAfter(MAX_DATE)
                || ChronoUnit.DAYS.between(from, to) >= 366) {
            throw new IllegalArgumentException("Chọn ngày bắt đầu và ngày kết thúc hợp lệ, tối đa 366 ngày.");
        }

        LocalDateTime start = from.atStartOfDay();
        LocalDateTime until = to.plusDays(1).atStartOfDay();
        Map<LocalDate, Receipts> byPeriod = new HashMap<>();
        Map<OrderType, Receipts> paidByType = new EnumMap<>(OrderType.class);
        Receipts total = Receipts.ZERO;
        for (var row : repository.paidDays(start, until, SUCCESS)) {
            Receipts receipts = new Receipts(row.getRevenue(), row.getPaidOrders());
            byPeriod.merge(periodStart(row.getDay(), granularity), receipts, Receipts::plus);
            paidByType.merge(reportType(row.getType(), row.getHasReservationTime()), receipts, Receipts::plus);
            total = total.plus(receipts);
        }

        Map<OrderStatus, Long> orderStatuses = new EnumMap<>(OrderStatus.class);
        Map<OrderType, Long> orderTypes = new EnumMap<>(OrderType.class);
        for (var row : repository.createdOrders(start, until)) {
            orderStatuses.merge(row.getStatus(), row.getCount(), Long::sum);
            orderTypes.merge(reportType(row.getType(), row.getHasReservationTime()), row.getCount(), Long::sum);
        }
        long legacy = repository.legacyPaidOrders(start, until, OrderStatus.PAID, SUCCESS);
        List<TopProduct> topProducts = repository.topProducts(start, until, SUCCESS, PageRequest.of(0, 5))
                .stream().map(row -> new TopProduct(row.getProductId(),
                        row.getName() == null ? "Món không còn trong danh mục" : row.getName(),
                        row.getQuantity(), row.getSales())).toList();

        BigDecimal average = total.count() == 0 ? BigDecimal.ZERO
                : total.amount().divide(BigDecimal.valueOf(total.count()), 2, RoundingMode.HALF_UP);
        Totals totals = new Totals(total.amount(), total.count(), average,
                orderTypes.values().stream().mapToLong(Long::longValue).sum(),
                PROCESSING.stream().mapToLong(status -> orderStatuses.getOrDefault(status, 0L)).sum(),
                orderStatuses.getOrDefault(OrderStatus.CANCELLED, 0L), orderTypes.getOrDefault(OrderType.DELIVERY, 0L),
                orderTypes.getOrDefault(OrderType.DINE_IN, 0L), legacy);

        List<TypeSummary> types = Arrays.stream(OrderType.values()).map(type -> {
            Receipts receipts = paidByType.getOrDefault(type, Receipts.ZERO);
            return new TypeSummary(type, receipts.amount(), receipts.count(), orderTypes.getOrDefault(type, 0L));
        }).toList();
        List<StatusCount> statuses = Arrays.stream(OrderStatus.values())
                .map(status -> new StatusCount(status, orderStatuses.getOrDefault(status, 0L))).toList();
        return new RevenueReport(from, to, ZONE.getId(), granularity, totals,
                timeline(from, to, granularity, byPeriod), types, statuses, topProducts);
    }

    private static OrderType reportType(OrderType type, boolean hasReservationTime) {
        // Check-in changes the workflow type to DINE_IN but preserves the booking's appointment.
        return type == OrderType.DINE_IN && hasReservationTime ? OrderType.RESERVATION : type;
    }

    private static LocalDate periodStart(LocalDate date, Granularity granularity) {
        return switch (granularity) {
            case DAY -> date;
            case WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> date.withDayOfMonth(1);
        };
    }

    private static List<PeriodRevenue> timeline(LocalDate from, LocalDate to, Granularity granularity,
                                                Map<LocalDate, Receipts> byPeriod) {
        List<PeriodRevenue> periods = new ArrayList<>();
        for (LocalDate current = periodStart(from, granularity); !current.isAfter(to); ) {
            LocalDate next = switch (granularity) {
                case DAY -> current.plusDays(1);
                case WEEK -> current.plusWeeks(1);
                case MONTH -> current.plusMonths(1);
            };
            Receipts receipts = byPeriod.getOrDefault(current, Receipts.ZERO);
            LocalDate periodEnd = next.minusDays(1);
            periods.add(new PeriodRevenue(current.isBefore(from) ? from : current,
                    periodEnd.isAfter(to) ? to : periodEnd, receipts.amount(), receipts.count()));
            current = next;
        }
        return periods;
    }

    private record Receipts(BigDecimal amount, long count) {
        private static final Receipts ZERO = new Receipts(BigDecimal.ZERO, 0);

        Receipts plus(Receipts other) {
            return new Receipts(amount.add(other.amount), count + other.count);
        }
    }
}
