package com.restaurant.DoAnChuyenNganh.repository;

import com.restaurant.DoAnChuyenNganh.entity.PaymentTransaction;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderStatus;
import com.restaurant.DoAnChuyenNganh.entity.enums.OrderType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public interface RevenueReportRepository extends Repository<PaymentTransaction, String> {
    String HAS_RESERVATION_TIME = "case when o.reservationTime is not null then true else false end";

    // Count the first confirmed receipt per order, even if a later duplicate falls inside the filter.
    String CONFIRMED_RECEIPT_IN_RANGE = """
            p.status = :success and p.amount > 0 and p.paidAt >= :from and p.paidAt < :until
            and not exists (
                select earlier.reference from PaymentTransaction earlier
                where earlier.order.id = p.order.id and earlier.status = :success and earlier.amount > 0
                  and (earlier.paidAt < p.paidAt or
                      (earlier.paidAt = p.paidAt and earlier.reference < p.reference))
            )
            """;

    @Query("""
            select cast(p.paidAt as LocalDate) as day, o.orderType as type,
                   """ + HAS_RESERVATION_TIME + """
                   as hasReservationTime, sum(p.amount) as revenue, count(p) as paidOrders
            from PaymentTransaction p join p.order o
            where
            """ + CONFIRMED_RECEIPT_IN_RANGE + " group by cast(p.paidAt as LocalDate), o.orderType, " + HAS_RESERVATION_TIME)
    List<PaidDay> paidDays(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until,
                          @Param("success") PaymentTransaction.Status success);

    @Query("""
            select o.status as status, o.orderType as type,
                   """ + HAS_RESERVATION_TIME + """
                   as hasReservationTime, count(o) as count
            from Order o where o.orderTime >= :from and o.orderTime < :until
            group by o.status, o.orderType,
            """ + HAS_RESERVATION_TIME)
    List<CreatedOrders> createdOrders(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until);

    @Query("""
            select count(o) from Order o
            where o.orderTime >= :from and o.orderTime < :until
              and (o.paymentCompleted = true or o.status = :paid)
              and not exists (
                  select p.reference from PaymentTransaction p
                  where p.order.id = o.id and p.status = :success and p.paidAt is not null and p.amount > 0
              )
            """)
    long legacyPaidOrders(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until,
                          @Param("paid") OrderStatus paid, @Param("success") PaymentTransaction.Status success);

    @Query("""
            select product.id as productId, product.name as name,
                   sum(d.quantity) as quantity, sum(d.price * d.quantity) as sales
            from OrderDetail d left join d.product product
            where d.order.id in (
                select p.order.id from PaymentTransaction p where
            """ + CONFIRMED_RECEIPT_IN_RANGE + """
            )
            group by product.id, product.name
            order by sum(d.quantity) desc, sum(d.price * d.quantity) desc, product.id
            """)
    List<SoldProduct> topProducts(@Param("from") LocalDateTime from, @Param("until") LocalDateTime until,
                                  @Param("success") PaymentTransaction.Status success, Pageable limit);

    interface PaidDay {
        LocalDate getDay();
        OrderType getType();
        boolean getHasReservationTime();
        BigDecimal getRevenue();
        long getPaidOrders();
    }

    interface CreatedOrders {
        OrderStatus getStatus();
        OrderType getType();
        boolean getHasReservationTime();
        long getCount();
    }

    interface SoldProduct {
        Integer getProductId();
        String getName();
        long getQuantity();
        BigDecimal getSales();
    }
}
