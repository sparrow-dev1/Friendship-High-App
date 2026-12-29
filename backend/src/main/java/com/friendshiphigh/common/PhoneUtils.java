package com.friendshiphigh.common;

/**
 * Normalizes Zimbabwean & general phone numbers so login and uniqueness checks
 * match regardless of spaces, hyphens, or +263 vs 07 prefix.
 */
public final class PhoneUtils {

    private PhoneUtils() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String cleaned = raw.trim().replaceAll("[\\s\\-()]+", "");
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.startsWith("+263") && cleaned.length() >= 12) {
            return "0" + cleaned.substring(4);
        }
        if (cleaned.startsWith("263") && cleaned.length() >= 11) {
            return "0" + cleaned.substring(3);
        }
        return cleaned;
    }
}
