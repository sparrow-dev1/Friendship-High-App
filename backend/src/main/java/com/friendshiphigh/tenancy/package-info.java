@FilterDef(
        name = "tenantFilter",
        parameters = @ParamDef(
                name = "tenantSchoolId",
                type = Long.class,
                resolver = TenantFilterResolver.class
        ),
        autoEnabled = true,
        applyToLoadByKey = true
)
package com.friendshiphigh.tenancy;

import org.hibernate.annotations.FilterDef;
import org.hibernate.annotations.ParamDef;

