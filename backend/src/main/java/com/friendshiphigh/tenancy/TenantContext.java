package com.friendshiphigh.tenancy;

import com.friendshiphigh.security.CustomUserDetails;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.function.Supplier;

/**
 * Holds the active request's tenant context ({@code schoolId}), with support for
 * explicit tenant overrides (e.g. unauthenticated Paynow webhooks or Super Admin
 * provisioning a newly registered school).
 */
public final class TenantContext {

    /** Sentinel indicating the current thread is explicitly bypassing tenant filtering. */
    public static final long BYPASS_FILTER = -1L;

    /** Sentinel that matches zero rows when a non-Super-Admin user lacks a schoolId. */
    public static final long NO_MATCH_SCHOOL_ID = -999_999L;

    private static final ThreadLocal<Long> EXPLICIT_TENANT = new ThreadLocal<>();
    private static final ThreadLocal<Boolean> BYPASS = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void setSchoolId(Long schoolId) {
        if (schoolId == null) {
            EXPLICIT_TENANT.remove();
        } else {
            EXPLICIT_TENANT.set(schoolId);
        }
    }

    public static void setBypass(boolean bypass) {
        if (bypass) {
            BYPASS.set(Boolean.TRUE);
        } else {
            BYPASS.remove();
        }
    }

    public static void clear() {
        EXPLICIT_TENANT.remove();
        BYPASS.remove();
    }

    /**
     * Runs {@code action} temporarily scoped to a specific {@code schoolId}
     * (used during Paynow webhooks or initial school seeding).
     */
    public static <T> T runWithSchoolId(Long schoolId, Supplier<T> action) {
        Long prevTenant = EXPLICIT_TENANT.get();
        Boolean prevBypass = BYPASS.get();
        try {
            BYPASS.remove();
            setSchoolId(schoolId);
            return action.get();
        } finally {
            if (prevTenant == null) {
                EXPLICIT_TENANT.remove();
            } else {
                EXPLICIT_TENANT.set(prevTenant);
            }
            if (prevBypass == null) {
                BYPASS.remove();
            } else {
                BYPASS.set(prevBypass);
            }
        }
    }

    /**
     * Runs {@code action} bypassing tenant filtering (e.g. global username/phone uniqueness check).
     */
    public static <T> T runBypassingTenantFilter(Supplier<T> action) {
        Boolean prevBypass = BYPASS.get();
        try {
            BYPASS.set(Boolean.TRUE);
            return action.get();
        } finally {
            if (prevBypass == null) {
                BYPASS.remove();
            } else {
                BYPASS.set(prevBypass);
            }
        }
    }

    /**
     * Resolves the Hibernate filter parameter {@code :tenantSchoolId}:
     * <ul>
     *   <li>{@code -1L} when explicitly bypassed, unauthenticated (login/reset/webhook), or {@code SUPER_ADMIN}.</li>
     *   <li>The user's {@code schoolId} for all tenant-scoped school roles.</li>
     *   <li>{@code -999999L} if a non-Super-Admin authenticated user unexpectedly has {@code schoolId == null}.</li>
     * </ul>
     */
    public static Long resolveFilterParameter() {
        if (Boolean.TRUE.equals(BYPASS.get())) {
            return BYPASS_FILTER;
        }
        Long explicit = EXPLICIT_TENANT.get();
        if (explicit != null) {
            return explicit;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return BYPASS_FILTER;
        }
        Object principal = auth.getPrincipal();
        if (principal instanceof CustomUserDetails userDetails) {
            if (userDetails.isSuperAdmin()) {
                return BYPASS_FILTER;
            }
            return userDetails.getSchoolId() != null ? userDetails.getSchoolId() : NO_MATCH_SCHOOL_ID;
        }
        return BYPASS_FILTER;
    }

    /**
     * Resolves the concrete {@code schoolId} to stamp onto newly persisted entities, or {@code null}
     * if executing as {@code SUPER_ADMIN} without an explicit tenant override.
     */
    public static Long resolveCurrentSchoolIdOrNull() {
        Long explicit = EXPLICIT_TENANT.get();
        if (explicit != null && explicit > 0) {
            return explicit;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof CustomUserDetails userDetails) {
            if (!userDetails.isSuperAdmin()) {
                return userDetails.getSchoolId();
            }
        }
        return null;
    }
}

