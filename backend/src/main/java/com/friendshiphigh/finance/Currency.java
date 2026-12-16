package com.friendshiphigh.finance;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/**
 * The only two currencies the school bills and collects in.
 * Stored verbatim ('USD' / 'ZiG') to match the V4 CHECK constraints.
 */
public enum Currency {
    USD,
    ZiG;

    @JsonValue
    public String code() {
        return name();
    }

    /** Accepts any casing ("zig", "ZIG", "ZiG") from API clients. */
    @JsonCreator
    public static Currency fromCode(String value) {
        if (value == null) {
            return null;
        }
        for (Currency c : values()) {
            if (c.name().equalsIgnoreCase(value.trim())) {
                return c;
            }
        }
        throw new IllegalArgumentException("Unsupported currency: " + value + " (allowed: USD, ZiG)");
    }
}
