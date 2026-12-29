package com.friendshiphigh.academics;

import com.friendshiphigh.tenancy.TenantEntityListener;
import com.friendshiphigh.tenancy.TenantScoped;
import com.friendshiphigh.users.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Filter;

import java.time.LocalDate;

@Entity
@Table(name = "teacher_profiles")
@EntityListeners(TenantEntityListener.class)
@Filter(name = "tenantFilter", condition = "(:tenantSchoolId = -1 OR school_id = :tenantSchoolId)")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class TeacherProfile implements TenantScoped {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Long id;

    @Column(name = "school_id")
    private Long schoolId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Column(name = "employee_number", length = 50)
    private String employeeNumber;

    @Column(name = "phone", length = 30)
    private String phone;

    @Column(name = "department", length = 100)
    private String department;

    @Column(name = "department_id")
    private Long departmentId;

    @Builder.Default
    @Column(name = "is_hod", nullable = false)
    private boolean hod = false;

    @Column(name = "specialization", length = 150)
    private String specialization;

    @Builder.Default
    @Column(name = "employment_type", nullable = false, length = 30)
    private String employmentType = "PERMANENT";

    @Builder.Default
    @Column(name = "status", nullable = false, length = 30)
    private String status = "ACTIVE";

    @Column(name = "end_date")
    private LocalDate endDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mentor_staff_id")
    private User mentorStaff;

    @Column(name = "institution", length = 150)
    private String institution;

    @Builder.Default
    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
