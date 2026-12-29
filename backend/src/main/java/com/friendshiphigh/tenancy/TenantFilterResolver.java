package com.friendshiphigh.tenancy;

import java.util.function.Supplier;

/**
 * Hibernate 7 {@code @ParamDef(resolver = ...)} supplier for automatic multi-tenant
 * query and key-load isolation across all school-scoped entities.
 */
public class TenantFilterResolver implements Supplier<Long> {

    @Override
    public Long get() {
        return TenantContext.resolveFilterParameter();
    }
}

