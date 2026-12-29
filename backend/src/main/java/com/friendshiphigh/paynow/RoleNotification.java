package com.friendshiphigh.paynow;

import com.friendshiphigh.tenancy.TenantEntityListener;
import com.friendshiphigh.tenancy.TenantScoped;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "role_notifications")
@EntityListeners(TenantEntityListener.class)
@Filter(name = "tenantFilter", condition = "(:tenantSchoolId = -1 OR school_id = :tenantSchoolId)")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoleNotification implements TenantScoped {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id")
    private Long schoolId;

    @Column(name = "target_role", nullable = false, length = 30)
    private String targetRole;

    @Column(name = "title", nullable = false, length = 180)
    private String title;

    @Column(name = "message", nullable = false, columnDefinition = "TEXT")
    private String message;

    @Column(name = "reference", length = 80)
    private String reference;

    @Column(name = "receipt_number", length = 50)
    private String receiptNumber;

    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "amount", precision = 12, scale = 2)
    private BigDecimal amount;

    @Builder.Default
    @Column(name = "is_read", nullable = false)
    private boolean read = false;

    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = OffsetDateTime.now();
        }
    }
}
