package com.friendshiphigh.tenancy;

import jakarta.persistence.PrePersist;

/**
 * JPA entity listener that automatically assigns {@code school_id} from {@link TenantContext}
 * whenever a school-scoped entity is persisted without an explicit {@code schoolId}.
 */
public class TenantEntityListener {

    @PrePersist
    public void assignSchoolOnCreate(Object entity) {
        if (entity instanceof TenantScoped scoped && scoped.getSchoolId() == null) {
            Long currentSchoolId = TenantContext.resolveCurrentSchoolIdOrNull();
            if (currentSchoolId != null) {
                scoped.setSchoolId(currentSchoolId);
            }
        }
    }
}

