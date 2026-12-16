package com.friendshiphigh.finance;

public enum PaymentMethod {
    BANK_DEPOSIT,
    ZIPIT,
    ECOCASH,
    POS_SWIPE,
    /** System-generated negative ledger entry; never accepted from capture requests. */
    REVERSAL
}
