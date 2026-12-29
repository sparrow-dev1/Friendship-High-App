package com.friendshiphigh.tenancy;

/**
 * Implemented by all tenant-owned JPA entities so {@link TenantEntityListener}
 * automatically stamps {@code schoolId} on {@code @PrePersist}.
 */
public interface TenantScoped {

    Long getSchoolId();

    void setSchoolId(Long schoolId);
}

