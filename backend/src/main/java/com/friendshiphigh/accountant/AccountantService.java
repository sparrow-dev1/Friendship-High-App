package com.friendshiphigh.accountant;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.accountant.dto.AccountantDtos.AccountantNotificationItem;
import com.friendshiphigh.accountant.dto.AccountantDtos.AccountantOverviewResponse;
import com.friendshiphigh.accountant.dto.AccountantDtos.CurrencyCollectionToday;
import com.friendshiphigh.accountant.dto.AccountantDtos.ManualPaymentRequest;
import com.friendshiphigh.accountant.dto.AccountantDtos.ReceiptPopResponse;
import com.friendshiphigh.accountant.dto.AccountantDtos.RecentAccountantPaymentItem;
import com.friendshiphigh.accountant.dto.AccountantDtos.StudentLedgerRow;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.finance.Currency;
import com.friendshiphigh.finance.Invoice;
import com.friendshiphigh.finance.InvoiceRepository;
import com.friendshiphigh.finance.InvoiceStatus;
import com.friendshiphigh.finance.Payment;
import com.friendshiphigh.finance.PaymentMethod;
import com.friendshiphigh.finance.PaymentRepository;
import com.friendshiphigh.finance.PaymentStatus;
import com.friendshiphigh.finance.Receipt;
import com.friendshiphigh.finance.ReceiptRepository;
import com.friendshiphigh.paynow.RoleNotification;
import com.friendshiphigh.paynow.RoleNotificationRepository;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentGuardianRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.Year;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountantService {

    private static final ZoneId HARARE_ZONE = ZoneId.of("Africa/Harare");

    private final TermRepository termRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final ReceiptRepository receiptRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final RoleNotificationRepository roleNotificationRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    // ------------------------------------------------------------------ Overview

    @Transactional(readOnly = true)
    public AccountantOverviewResponse getOverview(Long actorUserId) {
        String staffName = userRepository.findById(actorUserId)
                .map(User::getFullName)
                .orElse("Accountant");

        Optional<Term> termOpt = resolveCurrentTerm();
        String termName = termOpt.map(Term::getName).orElse("Current Term");

        // Today's isolated USD & ZiG collections (Africa/Harare)
        LocalDate today = LocalDate.now(HARARE_ZONE);
        OffsetDateTime startOfDay = today.atStartOfDay(HARARE_ZONE).toOffsetDateTime();
        OffsetDateTime endOfDay = today.plusDays(1).atStartOfDay(HARARE_ZONE).toOffsetDateTime();

        BigDecimal usdTotal = BigDecimal.ZERO;
        int usdCount = 0;
        BigDecimal zigTotal = BigDecimal.ZERO;
        int zigCount = 0;

        for (Object[] row : paymentRepository.summarizeConfirmedBetween(
                startOfDay, endOfDay, EnumSet.of(PaymentStatus.VERIFIED, PaymentStatus.REVERSED))) {
            Currency c = (Currency) row[0];
            long count = ((Number) row[2]).longValue();
            BigDecimal sum = (BigDecimal) row[3];
            if (c == Currency.USD) {
                usdTotal = usdTotal.add(sum);
                usdCount += (int) count;
            } else if (c == Currency.ZiG) {
                zigTotal = zigTotal.add(sum);
                zigCount += (int) count;
            }
        }

        // Cleared vs Owing student counts
        int clearedCount = 0;
        int owingCount = 0;
        if (termOpt.isPresent()) {
            List<StudentLedgerRow> ledger = buildTermLedger(termOpt.get());
            for (StudentLedgerRow row : ledger) {
                if (row.isCleared()) {
                    clearedCount++;
                } else {
                    owingCount++;
                }
            }
        }

        // Recent verified payments feed (newest first)
        List<Payment> verifiedPayments = paymentRepository.findByStatusOrderByCreatedAtAscIdAsc(PaymentStatus.VERIFIED);
        List<Payment> latestPayments = verifiedPayments.stream()
                .sorted(Comparator.comparing(
                        p -> p.getVerifiedAt() != null ? p.getVerifiedAt() : p.getCreatedAt(),
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(15)
                .toList();

        Map<Long, Receipt> receiptByPaymentId = new HashMap<>();
        if (!latestPayments.isEmpty()) {
            List<Long> paymentIds = latestPayments.stream().map(Payment::getId).toList();
            for (Receipt r : receiptRepository.findByPaymentIdIn(paymentIds)) {
                receiptByPaymentId.put(r.getPayment().getId(), r);
            }
        }

        List<RecentAccountantPaymentItem> newPayments = latestPayments.stream().map(p -> {
            Receipt r = receiptByPaymentId.get(p.getId());
            Student st = p.getEnrollment().getStudent();
            return new RecentAccountantPaymentItem(
                    p.getId(),
                    r != null ? r.getId() : null,
                    r != null ? r.getReceiptNumber() : null,
                    st.getId(),
                    st.getAdmissionNumber(),
                    st.getFirstName() + " " + st.getLastName(),
                    p.getEnrollment().getSchoolClass().getDisplayName(),
                    p.getCurrency().name(),
                    p.getAmount(),
                    p.getPaymentMethod().name(),
                    p.getBankReference(),
                    p.getVerifiedAt() != null ? p.getVerifiedAt() : p.getCreatedAt()
            );
        }).toList();

        List<AccountantNotificationItem> notifications = roleNotificationRepository
                .findTop20ByTargetRoleInOrderByCreatedAtDesc(List.of("ACCOUNTANT", "BURSAR"))
                .stream()
                .map(n -> new AccountantNotificationItem(
                        n.getId(),
                        n.getTitle(),
                        n.getMessage(),
                        n.getReceiptNumber(),
                        n.getCurrency(),
                        n.getAmount(),
                        n.getCreatedAt()
                ))
                .toList();

        return new AccountantOverviewResponse(
                staffName,
                termName,
                new CurrencyCollectionToday("USD", usdTotal.setScale(2, RoundingMode.HALF_UP), usdCount),
                new CurrencyCollectionToday("ZiG", zigTotal.setScale(2, RoundingMode.HALF_UP), zigCount),
                clearedCount,
                owingCount,
                newPayments,
                notifications
        );
    }

    // ------------------------------------------------------------------ Searchable Payments / Owing Ledger

    @Transactional(readOnly = true)
    public List<StudentLedgerRow> listPaymentsLedger(String statusRaw, String currencyRaw, String queryRaw) {
        Optional<Term> termOpt = resolveCurrentTerm();
        if (termOpt.isEmpty()) {
            return List.of();
        }
        String status = statusRaw != null ? statusRaw.trim().toUpperCase(Locale.ROOT) : "PAID";
        String currency = currencyRaw != null ? currencyRaw.trim().toUpperCase(Locale.ROOT) : "ALL";
        String q = queryRaw != null ? queryRaw.trim().toLowerCase(Locale.ROOT) : "";

        return buildTermLedger(termOpt.get()).stream()
                .filter(row -> {
                    if ("OWING".equals(status)) {
                        if ("USD".equals(currency)) return row.usdDue().compareTo(BigDecimal.ZERO) > 0;
                        if ("ZIG".equals(currency)) return row.zigDue().compareTo(BigDecimal.ZERO) > 0;
                        return !row.isCleared();
                    }
                    // PAID view: students who are cleared OR have paid > 0 in the selected currency
                    if ("USD".equals(currency)) return row.usdPaid().compareTo(BigDecimal.ZERO) > 0;
                    if ("ZIG".equals(currency)) return row.zigPaid().compareTo(BigDecimal.ZERO) > 0;
                    return row.isCleared()
                            || row.usdPaid().compareTo(BigDecimal.ZERO) > 0
                            || row.zigPaid().compareTo(BigDecimal.ZERO) > 0;
                })
                .filter(row -> {
                    if (q.isEmpty()) return true;
                    return row.studentFullName().toLowerCase(Locale.ROOT).contains(q)
                            || row.admissionNumber().toLowerCase(Locale.ROOT).contains(q)
                            || row.className().toLowerCase(Locale.ROOT).contains(q)
                            || (row.lastReceiptNumber() != null && row.lastReceiptNumber().toLowerCase(Locale.ROOT).contains(q));
                })
                .toList();
    }

    // ------------------------------------------------------------------ Record Manual Payment (Auto-POP)

    @Transactional
    public ReceiptPopResponse recordManualPayment(ManualPaymentRequest request, Long actorUserId) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(request.enrollmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + request.enrollmentId()));
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        Currency currency = parseCurrency(request.currency());
        PaymentMethod method = parsePaymentMethod(request.paymentMethod());
        BigDecimal amount = request.amount().setScale(2, RoundingMode.HALF_UP);
        LocalDate depositDate = request.depositDate() != null ? request.depositDate() : LocalDate.now(HARARE_ZONE);
        OffsetDateTime now = OffsetDateTime.now();

        String ref = (request.reference() != null && !request.reference().isBlank())
                ? request.reference().trim()
                : "MAN-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        if (paymentRepository.existsByBankReference(ref)) {
            throw new BadRequestException("A payment with reference '" + ref + "' already exists.");
        }

        Invoice invoice = invoiceRepository.findByEnrollmentIdAndCurrency(enrollment.getId(), currency).orElse(null);

        Payment payment = Payment.builder()
                .enrollment(enrollment)
                .invoice(invoice)
                .currency(currency)
                .amount(amount)
                .paymentMethod(method)
                .bankName(request.bankName() != null && !request.bankName().isBlank()
                        ? request.bankName().trim() : "School Accounts Office")
                .bankReference(ref)
                .depositDate(depositDate)
                .status(PaymentStatus.VERIFIED)
                .notes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null)
                .capturedBy(actor)
                .verifiedBy(actor)
                .verifiedAt(now)
                .build();
        Payment savedPayment = paymentRepository.save(payment);

        Long seq = receiptRepository.nextReceiptSequence();
        String receiptNumber = String.format("POP-%d-%05d", Year.now().getValue(), seq);

        Receipt receipt = Receipt.builder()
                .receiptNumber(receiptNumber)
                .payment(savedPayment)
                .issuedBy(actor)
                .issuedAt(now)
                .build();
        Receipt savedReceipt = receiptRepository.save(receipt);

        // Update matching isolated currency invoice status
        if (invoice != null) {
            BigDecimal netPaid = paymentRepository.sumAmountByInvoiceAndStatuses(
                    invoice.getId(), EnumSet.of(PaymentStatus.VERIFIED, PaymentStatus.REVERSED));
            if (netPaid.compareTo(invoice.getTotalAmount()) >= 0) {
                invoice.setStatus(InvoiceStatus.PAID);
            } else if (netPaid.compareTo(BigDecimal.ZERO) > 0) {
                invoice.setStatus(InvoiceStatus.PARTIALLY_PAID);
            }
            invoiceRepository.save(invoice);
        }

        Student student = enrollment.getStudent();
        String studentFullName = student.getFirstName() + " " + student.getLastName();
        String notifTitle = "Fee Payment Recorded · " + currency.name() + " " + amount;
        String notifMsg = studentFullName + " (" + student.getAdmissionNumber() + ", "
                + enrollment.getSchoolClass().getDisplayName() + ") paid " + currency.name() + " " + amount
                + " via " + method.name() + ". POP: " + receiptNumber + ".";

        roleNotificationRepository.saveAll(List.of(
                RoleNotification.builder()
                        .targetRole("HEAD")
                        .title(notifTitle)
                        .message(notifMsg)
                        .reference(ref)
                        .receiptNumber(receiptNumber)
                        .currency(currency.name())
                        .amount(amount)
                        .build(),
                RoleNotification.builder()
                        .targetRole("ACCOUNTANT")
                        .title(notifTitle)
                        .message(notifMsg)
                        .reference(ref)
                        .receiptNumber(receiptNumber)
                        .currency(currency.name())
                        .amount(amount)
                        .build()
        ));

        auditService.log("ACCOUNTANT_MANUAL_PAYMENT", "payments", savedPayment.getId().toString(),
                Map.of(
                        "receiptNumber", receiptNumber,
                        "currency", currency.name(),
                        "amount", amount.toPlainString(),
                        "method", method.name(),
                        "student", studentFullName
                ));

        return toPopResponse(savedReceipt);
    }

    // ------------------------------------------------------------------ Structured POP / Receipt Data

    @Transactional(readOnly = true)
    public ReceiptPopResponse getReceiptPop(Long receiptId) {
        Receipt receipt = receiptRepository.findById(receiptId)
                .orElseThrow(() -> new ResourceNotFoundException("Receipt not found: " + receiptId));
        return toPopResponse(receipt);
    }

    // ------------------------------------------------------------------ Helpers

    private List<StudentLedgerRow> buildTermLedger(Term term) {
        List<Enrollment> enrollments = enrollmentRepository
                .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(term.getId())
                .stream()
                .filter(e -> e.getStudent() != null && "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                .toList();

        if (enrollments.isEmpty()) {
            return List.of();
        }

        // 1. Bulk invoiced totals by (enrollmentId, currency)
        Map<Long, BigDecimal> usdBilledByEnrollment = new HashMap<>();
        Map<Long, BigDecimal> zigBilledByEnrollment = new HashMap<>();
        for (Object[] r : invoiceRepository.sumInvoicedByEnrollmentAndCurrencyForTerm(term.getId())) {
            Long enrId = ((Number) r[0]).longValue();
            Currency c = (Currency) r[1];
            BigDecimal amt = (BigDecimal) r[2];
            if (c == Currency.USD) usdBilledByEnrollment.merge(enrId, amt, BigDecimal::add);
            else if (c == Currency.ZiG) zigBilledByEnrollment.merge(enrId, amt, BigDecimal::add);
        }

        // 2. Bulk confirmed payment totals by (enrollmentId, currency)
        Map<Long, BigDecimal> usdPaidByEnrollment = new HashMap<>();
        Map<Long, BigDecimal> zigPaidByEnrollment = new HashMap<>();
        for (Object[] r : paymentRepository.sumByEnrollmentCurrencyAndStatusForTerm(term.getId())) {
            Long enrId = ((Number) r[0]).longValue();
            Currency c = (Currency) r[1];
            PaymentStatus ps = (PaymentStatus) r[2];
            BigDecimal amt = (BigDecimal) r[3];
            if (ps == PaymentStatus.VERIFIED || ps == PaymentStatus.REVERSED) {
                if (c == Currency.USD) usdPaidByEnrollment.merge(enrId, amt, BigDecimal::add);
                else if (c == Currency.ZiG) zigPaidByEnrollment.merge(enrId, amt, BigDecimal::add);
            }
        }

        // 3. Bulk latest receipt per enrollment
        Map<Long, Receipt> latestReceiptByEnrollment = new HashMap<>();
        for (Receipt r : receiptRepository.findByPaymentEnrollmentTermIdOrderByIssuedAtAscIdAsc(term.getId())) {
            if (r.getPayment() != null && r.getPayment().getEnrollment() != null) {
                latestReceiptByEnrollment.put(r.getPayment().getEnrollment().getId(), r);
            }
        }

        // 4. Bulk guardians for all enrolled students
        List<Long> studentIds = enrollments.stream().map(e -> e.getStudent().getId()).distinct().toList();
        Map<Long, List<StudentGuardian>> guardiansByStudentId = new HashMap<>();
        for (StudentGuardian sg : studentGuardianRepository.findByStudentIdIn(studentIds)) {
            guardiansByStudentId.computeIfAbsent(sg.getStudent().getId(), k -> new ArrayList<>()).add(sg);
        }

        List<StudentLedgerRow> rows = new ArrayList<>(enrollments.size());
        for (Enrollment e : enrollments) {
            Student st = e.getStudent();
            BigDecimal usdBilled = usdBilledByEnrollment.getOrDefault(e.getId(), BigDecimal.ZERO);
            BigDecimal zigBilled = zigBilledByEnrollment.getOrDefault(e.getId(), BigDecimal.ZERO);
            BigDecimal usdPaid = usdPaidByEnrollment.getOrDefault(e.getId(), BigDecimal.ZERO);
            BigDecimal zigPaid = zigPaidByEnrollment.getOrDefault(e.getId(), BigDecimal.ZERO);

            BigDecimal usdDue = usdBilled.subtract(usdPaid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal zigDue = zigBilled.subtract(zigPaid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            boolean isCleared = usdDue.compareTo(BigDecimal.ZERO) == 0 && zigDue.compareTo(BigDecimal.ZERO) == 0;

            Receipt latestReceipt = latestReceiptByEnrollment.get(e.getId());
            Payment latestPayment = latestReceipt != null ? latestReceipt.getPayment() : null;

            List<StudentGuardian> guardians = guardiansByStudentId.getOrDefault(st.getId(), List.of());
            StudentGuardian primary = guardians.stream()
                    .filter(StudentGuardian::isPrimaryContact)
                    .findFirst()
                    .orElse(guardians.isEmpty() ? null : guardians.get(0));

            String guardianName = primary != null
                    ? primary.getParent().getFirstName() + " " + primary.getParent().getLastName()
                    : null;
            String guardianPhone = primary != null ? primary.getParent().getPhonePrimary() : null;

            rows.add(new StudentLedgerRow(
                    e.getId(),
                    st.getId(),
                    st.getAdmissionNumber(),
                    st.getFirstName() + " " + st.getLastName(),
                    e.getSchoolClass().getDisplayName(),
                    guardianName,
                    guardianPhone,
                    usdBilled.setScale(2, RoundingMode.HALF_UP),
                    usdPaid.setScale(2, RoundingMode.HALF_UP),
                    usdDue,
                    zigBilled.setScale(2, RoundingMode.HALF_UP),
                    zigPaid.setScale(2, RoundingMode.HALF_UP),
                    zigDue,
                    isCleared,
                    latestReceipt != null ? latestReceipt.getId() : null,
                    latestReceipt != null ? latestReceipt.getReceiptNumber() : null,
                    latestPayment != null ? latestPayment.getPaymentMethod().name() : null,
                    latestPayment != null ? latestPayment.getBankReference() : null,
                    latestPayment != null ? latestPayment.getCurrency().name() : null,
                    latestPayment != null ? latestPayment.getAmount() : null,
                    latestReceipt != null ? latestReceipt.getIssuedAt() : null
            ));
        }
        return rows;
    }

    private ReceiptPopResponse toPopResponse(Receipt r) {
        Payment p = r.getPayment();
        Enrollment e = p.getEnrollment();
        Student st = e.getStudent();
        return new ReceiptPopResponse(
                r.getId(),
                r.getReceiptNumber(),
                "Friendship High School",
                e.getTerm().getName(),
                st.getFirstName() + " " + st.getLastName(),
                st.getAdmissionNumber(),
                e.getSchoolClass().getDisplayName(),
                p.getCurrency().name(),
                p.getAmount(),
                p.getPaymentMethod().name(),
                p.getBankName(),
                p.getBankReference(),
                r.getIssuedBy().getFullName(),
                r.getIssuedAt(),
                p.getNotes()
        );
    }

    private Optional<Term> resolveCurrentTerm() {
        return termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
    }

    private static Currency parseCurrency(String raw) {
        if ("USD".equalsIgnoreCase(raw.trim())) return Currency.USD;
        if ("ZIG".equalsIgnoreCase(raw.trim())) return Currency.ZiG;
        throw new BadRequestException("Currency must be strictly USD or ZiG");
    }

    private static PaymentMethod parsePaymentMethod(String raw) {
        String norm = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_');
        if ("CASH".equals(norm)) return PaymentMethod.BANK_DEPOSIT;
        try {
            PaymentMethod m = PaymentMethod.valueOf(norm);
            if (m == PaymentMethod.REVERSAL) {
                throw new BadRequestException("Use reversal flow for reversals.");
            }
            return m;
        } catch (IllegalArgumentException ex) {
            return PaymentMethod.BANK_DEPOSIT;
        }
    }
}
