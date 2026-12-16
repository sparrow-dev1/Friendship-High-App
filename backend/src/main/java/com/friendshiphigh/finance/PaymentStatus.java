package com.friendshiphigh.finance;

import java.util.List;

public enum PaymentStatus {
    PENDING_VERIFICATION,
    VERIFIED,
    REJECTED,
    REVERSED;

    /**
     * Statuses that form the confirmed ledger. A reversed original (+amount, REVERSED) and its
     * reversal entry (-amount, VERIFIED) net to zero, so summing both keeps history intact.
     */
    public static final List<PaymentStatus> LEDGER_STATUSES = List.of(VERIFIED, REVERSED);
}
