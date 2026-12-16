package com.friendshiphigh.finance;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.finance.dto.FinanceDtos.CapturePaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.CreateFeeStructureRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.CurrencyBalance;
import com.friendshiphigh.finance.dto.FinanceDtos.CurrencyDailySummary;
import com.friendshiphigh.finance.dto.FinanceDtos.DailySummaryResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.FeeStructureResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.GenerateInvoicesRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.GenerateInvoicesResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.InvoiceItemResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.InvoiceResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.ItemAllocation;
import com.friendshiphigh.finance.dto.FinanceDtos.MethodBreakdown;
import com.friendshiphigh.finance.dto.FinanceDtos.PaymentResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.ReceiptResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.RejectPaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.ReversePaymentRequest;
import com.friendshiphigh.finance.dto.FinanceDtos.ReversePaymentResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.StudentStatementResponse;
import com.friendshiphigh.finance.dto.FinanceDtos.VerifyPaymentResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Dual-currency (USD / ZiG) finance engine.
 *
 * <p>Ledger rules:
 * <ul>
 *   <li>USD and ZiG are never converted or netted against each other; every total is per currency.</li>
 *   <li>Payments are never deleted and their monetary fields are never edited. A mistake on a verified
 *       payment is corrected by a negative {@code REVERSAL} entry linked to the original.</li>
 *   <li>Balances and invoice statuses are always recomputed from the ledger, never stored as running totals.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class FinanceService {

    public static final ZoneId SCHOOL_ZONE = ZoneId.of("Africa/Harare");

    private static final String ROLES_VERIFY = "hasAnyRole('BURSAR', 'HEAD', 'DEPUTY_HEAD')";
    private static final String ROLES_REVERSE = "hasAnyRole('BURSAR', 'HEAD')";
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final Comparator<FeeStructure> FEE_ORDER =
            Comparator.comparing(FeeStructure::getPriorityOrder).thenComparing(FeeStructure::getId);
    private static final Comparator<InvoiceItem> ITEM_ORDER =
            Comparator.comparing(InvoiceItem::getPriorityOrder)
                    .thenComparing(InvoiceItem::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private final FeeStructureRepository feeStructureRepository;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final ReceiptRepository receiptRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final TermRepository termRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    // =====================================================================================
    // Fee structures
    // =====================================================================================

    @Transactional
    public FeeStructureResponse createFeeStructure(CreateFeeStructureRequest request) {
        Term term = termRepository.findWithYearById(request.termId())
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + request.termId()));

        String itemCode = request.itemCode().trim().toUpperCase(Locale.ROOT);
        if (feeStructureRepository.existsByTermIdAndFormLevelAndCurrencyAndItemCodeAndActiveTrue(
                term.getId(), request.formLevel(), request.currency(), itemCode)) {
            throw new ConflictException("An active " + request.currency() + " fee item '" + itemCode + "' already exists for "
                    + term.getName() + " (" + describeFormLevel(request.formLevel()) + ")");
        }

        FeeStructure saved = feeStructureRepository.save(FeeStructure.builder()
                .academicYear(term.getAcademicYear())
                .term(term)
                .formLevel(request.formLevel())
                .currency(request.currency())
                .itemCode(itemCode)
                .description(request.description().trim())
                .amount(money(request.amount()))
                .priorityOrder(request.priorityOrder() != null ? request.priorityOrder() : 1)
                .active(true)
                .build());

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("termId", term.getId());
        details.put("termName", term.getName());
        details.put("academicYear", term.getAcademicYear().getYearName());
        details.put("formLevel", saved.getFormLevel());
        details.put("currency", saved.getCurrency().code());
        details.put("itemCode", saved.getItemCode());
        details.put("amount", saved.getAmount().toPlainString());
        details.put("priorityOrder", saved.getPriorityOrder());
        auditService.log("FEE_STRUCTURE_CREATED", "fee_structures", String.valueOf(saved.getId()), details);

        return toFeeStructureResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<FeeStructureResponse> listFeeStructures(Long termId, Currency currency, Integer formLevel, boolean activeOnly) {
        List<FeeStructure> source = (termId != null)
                ? feeStructureRepository.findByTermIdOrderByCurrencyAscPriorityOrderAscIdAsc(termId)
                : feeStructureRepository.findAllByOrderByTermIdDescCurrencyAscPriorityOrderAscIdAsc();

        return source.stream()
                .filter(f -> !activeOnly || f.isActive())
                .filter(f -> currency == null || f.getCurrency() == currency)
                .filter(f -> formLevel == null || f.appliesToFormLevel(formLevel))
                .map(this::toFeeStructureResponse)
                .toList();
    }

    // =====================================================================================
    // Invoice generation
    // =====================================================================================

    @Transactional
    public GenerateInvoicesResponse generateTermInvoices(GenerateInvoicesRequest request) {
        Term term = termRepository.findWithYearById(request.termId())
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + request.termId()));

        LocalDate issuedDate = request.issuedDate() != null ? request.issuedDate() : LocalDate.now(SCHOOL_ZONE);
        if (request.dueDate() != null && request.dueDate().isBefore(issuedDate)) {
            throw new BadRequestException("Due date cannot be before the issued date");
        }

        List<Enrollment> enrollments = resolveInvoiceTargets(term, request);

        List<FeeStructure> activeFees = feeStructureRepository
                .findByTermIdAndActiveTrueOrderByCurrencyAscPriorityOrderAscIdAsc(term.getId());
        if (activeFees.isEmpty()) {
            throw new BadRequestException("No active fee structures are configured for "
                    + term.getName() + " (" + term.getAcademicYear().getYearName() + ")");
        }

        Set<String> alreadyInvoiced = new HashSet<>();
        for (Object[] row : invoiceRepository.findInvoicedEnrollmentCurrencyPairsByTermId(term.getId())) {
            alreadyInvoiced.add(invoiceKey((Long) row[0], (Currency) row[1]));
        }

        User creator = currentUserRef();
        List<InvoiceResponse> created = new ArrayList<>();
        int skippedAlreadyInvoiced = 0;
        int skippedNoFees = 0;
        int skippedInactive = 0;

        for (Enrollment enrollment : enrollments) {
            if (!"ENROLLED".equalsIgnoreCase(enrollment.getStatus())) {
                skippedInactive++;
                continue;
            }

            Map<Currency, List<FeeStructure>> feesByCurrency =
                    applicableFees(activeFees, enrollment.getSchoolClass().getFormLevel());
            if (feesByCurrency.isEmpty()) {
                skippedNoFees++;
                continue;
            }

            for (Map.Entry<Currency, List<FeeStructure>> entry : feesByCurrency.entrySet()) {
                Currency currency = entry.getKey();
                String key = invoiceKey(enrollment.getId(), currency);
                if (alreadyInvoiced.contains(key)) {
                    skippedAlreadyInvoiced++;
                    continue;
                }

                Invoice invoice = buildInvoice(enrollment, currency, entry.getValue(), issuedDate, request.dueDate(), creator);
                invoiceRepository.save(invoice);
                alreadyInvoiced.add(key);

                attachUnlinkedPayments(invoice);
                created.add(toInvoiceResponse(invoice));
            }
        }

        if (!created.isEmpty()) {
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("termId", term.getId());
            details.put("termName", term.getName());
            details.put("classId", request.classId());
            details.put("enrollmentId", request.enrollmentId());
            details.put("invoicesCreated", created.size());
            details.put("invoiceNumbers", created.stream().map(InvoiceResponse::invoiceNumber).toList());
            details.put("totalsByCurrency", sumInvoiceTotals(created));
            auditService.log("INVOICES_GENERATED", "invoices", "term:" + term.getId(), details);
        }

        return new GenerateInvoicesResponse(
                term.getId(),
                enrollments.size(),
                created.size(),
                skippedAlreadyInvoiced,
                skippedNoFees,
                skippedInactive,
                created
        );
    }

    private List<Enrollment> resolveInvoiceTargets(Term term, GenerateInvoicesRequest request) {
        if (request.enrollmentId() != null) {
            Enrollment enrollment = enrollmentRepository.findWithDetailsById(request.enrollmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + request.enrollmentId()));
            if (!enrollment.getTerm().getId().equals(term.getId())) {
                throw new BadRequestException("Enrollment " + enrollment.getId() + " does not belong to " + term.getName());
            }
            if (request.classId() != null && !enrollment.getSchoolClass().getId().equals(request.classId())) {
                throw new BadRequestException("Enrollment " + enrollment.getId() + " is not in class " + request.classId());
            }
            return List.of(enrollment);
        }
        if (request.classId() != null) {
            return enrollmentRepository.findByTermIdAndSchoolClassIdOrderByStudentLastNameAscStudentFirstNameAsc(
                    term.getId(), request.classId());
        }
        return enrollmentRepository.findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(
                term.getId());
    }

    /**
     * Selects the fee lines applicable to a form level, grouped by currency. A form-specific line
     * overrides an all-forms line with the same currency and item code, so a student is never
     * billed twice for e.g. TUITION.
     */
    private Map<Currency, List<FeeStructure>> applicableFees(List<FeeStructure> activeFees, Integer formLevel) {
        Map<Currency, Map<String, FeeStructure>> chosen = new EnumMap<>(Currency.class);
        for (FeeStructure fee : activeFees) {
            if (!fee.appliesToFormLevel(formLevel)) {
                continue;
            }
            Map<String, FeeStructure> byCode = chosen.computeIfAbsent(fee.getCurrency(), c -> new LinkedHashMap<>());
            FeeStructure existing = byCode.get(fee.getItemCode());
            if (existing == null || (existing.getFormLevel() == null && fee.getFormLevel() != null)) {
                byCode.put(fee.getItemCode(), fee);
            }
        }

        Map<Currency, List<FeeStructure>> result = new EnumMap<>(Currency.class);
        chosen.forEach((currency, byCode) -> {
            List<FeeStructure> lines = new ArrayList<>(byCode.values());
            lines.sort(FEE_ORDER);
            if (!lines.isEmpty()) {
                result.put(currency, lines);
            }
        });
        return result;
    }

    private Invoice buildInvoice(Enrollment enrollment, Currency currency, List<FeeStructure> lines,
                                 LocalDate issuedDate, LocalDate dueDate, User creator) {
        BigDecimal total = lines.stream()
                .map(FeeStructure::getAmount)
                .reduce(ZERO, BigDecimal::add);

        Invoice invoice = Invoice.builder()
                .invoiceNumber(nextInvoiceNumber(issuedDate))
                .enrollment(enrollment)
                .currency(currency)
                .totalAmount(money(total))
                .status(total.signum() == 0 ? InvoiceStatus.PAID : InvoiceStatus.UNPAID)
                .issuedDate(issuedDate)
                .dueDate(dueDate)
                .createdBy(creator)
                .build();

        for (FeeStructure fee : lines) {
            invoice.addItem(InvoiceItem.builder()
                    .feeStructure(fee)
                    .itemCode(fee.getItemCode())
                    .description(fee.getDescription())
                    .amount(money(fee.getAmount()))
                    .priorityOrder(fee.getPriorityOrder())
                    .build());
        }
        return invoice;
    }

    /** Deposits captured before the invoice existed are linked to it and counted immediately. */
    private void attachUnlinkedPayments(Invoice invoice) {
        List<Payment> unlinked = paymentRepository.findByEnrollmentIdAndCurrencyAndInvoiceIsNull(
                invoice.getEnrollment().getId(), invoice.getCurrency());
        if (unlinked.isEmpty()) {
            return;
        }
        for (Payment payment : unlinked) {
            payment.setInvoice(invoice);
        }
        paymentRepository.saveAll(unlinked);
        paymentRepository.flush();
        refreshInvoiceStatus(invoice.getId());
    }

    // =====================================================================================
    // Payment capture, verification, rejection and reversal
    // =====================================================================================

    @Transactional
    public PaymentResponse capturePayment(CapturePaymentRequest request) {
        if (request.paymentMethod() == PaymentMethod.REVERSAL) {
            throw new BadRequestException("REVERSAL entries are system-generated and cannot be captured manually");
        }

        Enrollment enrollment = enrollmentRepository.findWithDetailsById(request.enrollmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + request.enrollmentId()));

        String bankReference = normalizeReference(request.bankReference());
        if (paymentRepository.existsByBankReference(bankReference)) {
            throw new ConflictException("Bank reference '" + bankReference + "' has already been captured");
        }

        Invoice invoice;
        if (request.invoiceId() != null) {
            invoice = invoiceRepository.findById(request.invoiceId())
                    .orElseThrow(() -> new ResourceNotFoundException("Invoice not found: " + request.invoiceId()));
            if (!invoice.getEnrollment().getId().equals(enrollment.getId())) {
                throw new BadRequestException("Invoice " + invoice.getInvoiceNumber()
                        + " does not belong to enrollment " + enrollment.getId());
            }
            if (invoice.getCurrency() != request.currency()) {
                throw new BadRequestException("Currency mismatch: invoice " + invoice.getInvoiceNumber()
                        + " is billed in " + invoice.getCurrency().code()
                        + " but the deposit is in " + request.currency().code()
                        + ". USD and ZiG are never mixed.");
            }
        } else {
            invoice = invoiceRepository.findByEnrollmentIdAndCurrency(enrollment.getId(), request.currency())
                    .orElse(null);
        }

        Payment saved = paymentRepository.saveAndFlush(Payment.builder()
                .enrollment(enrollment)
                .invoice(invoice)
                .currency(request.currency())
                .amount(money(request.amount()))
                .paymentMethod(request.paymentMethod())
                .bankName(trimToNull(request.bankName()))
                .bankReference(bankReference)
                .depositDate(request.depositDate())
                .status(PaymentStatus.PENDING_VERIFICATION)
                .exchangeRateSnapshot(request.exchangeRateSnapshot() != null
                        ? request.exchangeRateSnapshot().setScale(4, RoundingMode.UNNECESSARY)
                        : null)
                .notes(trimToNull(request.notes()))
                .capturedBy(currentUserRef())
                .build());

        Map<String, Object> details = paymentAuditDetails(saved);
        auditService.log("PAYMENT_CAPTURED", "payments", String.valueOf(saved.getId()), details);

        return toPaymentResponse(saved, null);
    }

    @Transactional
    @PreAuthorize(ROLES_VERIFY)
    public VerifyPaymentResponse verifyPayment(Long paymentId) {
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found: " + paymentId));

        if (payment.getPaymentMethod() == PaymentMethod.REVERSAL) {
            throw new BadRequestException("Reversal entries do not require verification");
        }
        if (payment.getStatus() != PaymentStatus.PENDING_VERIFICATION) {
            throw new ConflictException("Payment " + paymentId + " cannot be verified; current status is " + payment.getStatus());
        }
        if (receiptRepository.existsByPaymentId(paymentId)) {
            throw new ConflictException("A receipt has already been issued for payment " + paymentId);
        }

        if (payment.getInvoice() == null) {
            invoiceRepository.findByEnrollmentIdAndCurrency(payment.getEnrollment().getId(), payment.getCurrency())
                    .ifPresent(payment::setInvoice);
        } else if (payment.getInvoice().getCurrency() != payment.getCurrency()) {
            throw new ConflictException("Ledger integrity error: payment currency does not match its invoice");
        }

        User verifier = currentUserRef();
        OffsetDateTime now = OffsetDateTime.now(SCHOOL_ZONE);
        payment.setStatus(PaymentStatus.VERIFIED);
        payment.setVerifiedBy(verifier);
        payment.setVerifiedAt(now);
        paymentRepository.saveAndFlush(payment);

        Receipt receipt = receiptRepository.save(Receipt.builder()
                .receiptNumber(nextReceiptNumber(now.toLocalDate()))
                .payment(payment)
                .issuedAt(now)
                .issuedBy(verifier)
                .build());

        InvoiceStatus invoiceStatus = payment.getInvoice() != null
                ? refreshInvoiceStatus(payment.getInvoice().getId())
                : null;

        Map<String, Object> details = paymentAuditDetails(payment);
        details.put("receiptNumber", receipt.getReceiptNumber());
        details.put("invoiceStatus", invoiceStatus != null ? invoiceStatus.name() : null);
        auditService.log("PAYMENT_VERIFIED", "payments", String.valueOf(payment.getId()), details);

        return new VerifyPaymentResponse(
                toPaymentResponse(payment, receipt.getReceiptNumber()),
                toReceiptResponse(receipt),
                invoiceStatus
        );
    }

    @Transactional
    @PreAuthorize(ROLES_VERIFY)
    public PaymentResponse rejectPayment(Long paymentId, RejectPaymentRequest request) {
        Payment payment = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found: " + paymentId));

        if (payment.getStatus() != PaymentStatus.PENDING_VERIFICATION) {
            throw new ConflictException("Only payments awaiting verification can be rejected; current status is "
                    + payment.getStatus() + (payment.getStatus() == PaymentStatus.VERIFIED ? " (use reversal instead)" : ""));
        }

        payment.setStatus(PaymentStatus.REJECTED);
        paymentRepository.saveAndFlush(payment);

        Map<String, Object> details = paymentAuditDetails(payment);
        details.put("reason", request.reason().trim());
        auditService.log("PAYMENT_REJECTED", "payments", String.valueOf(payment.getId()), details);

        return toPaymentResponse(payment, null);
    }

    @Transactional
    @PreAuthorize(ROLES_REVERSE)
    public ReversePaymentResponse reversePayment(Long paymentId, ReversePaymentRequest request) {
        Payment original = paymentRepository.findByIdForUpdate(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found: " + paymentId));

        if (original.getPaymentMethod() == PaymentMethod.REVERSAL) {
            throw new BadRequestException("A reversal entry cannot itself be reversed");
        }
        if (original.getStatus() != PaymentStatus.VERIFIED) {
            throw new ConflictException("Only VERIFIED payments can be reversed; payment " + paymentId
                    + " is " + original.getStatus());
        }

        String reason = request.reason().trim();
        String receiptNumber = receiptRepository.findByPaymentId(original.getId())
                .map(Receipt::getReceiptNumber)
                .orElse(null);

        User actor = currentUserRef();
        OffsetDateTime now = OffsetDateTime.now(SCHOOL_ZONE);

        Payment reversal = paymentRepository.save(Payment.builder()
                .enrollment(original.getEnrollment())
                .invoice(original.getInvoice())
                .currency(original.getCurrency())
                .amount(original.getAmount().negate())
                .paymentMethod(PaymentMethod.REVERSAL)
                .depositDate(now.toLocalDate())
                .status(PaymentStatus.VERIFIED)
                .reversedPayment(original)
                .exchangeRateSnapshot(original.getExchangeRateSnapshot())
                .notes("Reversal of payment #" + original.getId()
                        + (receiptNumber != null ? " (receipt " + receiptNumber + ")" : "")
                        + ": " + reason)
                .capturedBy(actor)
                .verifiedBy(actor)
                .verifiedAt(now)
                .build());

        // The only change ever made to a verified payment: its workflow status.
        original.setStatus(PaymentStatus.REVERSED);
        paymentRepository.saveAndFlush(original);

        InvoiceStatus invoiceStatus = original.getInvoice() != null
                ? refreshInvoiceStatus(original.getInvoice().getId())
                : null;

        Map<String, Object> details = paymentAuditDetails(original);
        details.put("reason", reason);
        details.put("reversalPaymentId", reversal.getId());
        details.put("reversalAmount", reversal.getAmount().toPlainString());
        details.put("originalReceiptNumber", receiptNumber);
        details.put("invoiceStatus", invoiceStatus != null ? invoiceStatus.name() : null);
        auditService.log("PAYMENT_REVERSED", "payments", String.valueOf(original.getId()), details);

        return new ReversePaymentResponse(
                toPaymentResponse(original, receiptNumber),
                toPaymentResponse(reversal, null),
                invoiceStatus
        );
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> listPayments(PaymentStatus status, Long enrollmentId) {
        List<Payment> payments;
        if (enrollmentId != null && status != null) {
            payments = paymentRepository.findByEnrollmentIdAndStatusOrderByCreatedAtAscIdAsc(enrollmentId, status);
        } else if (enrollmentId != null) {
            payments = paymentRepository.findByEnrollmentIdOrderByCreatedAtAscIdAsc(enrollmentId);
        } else {
            payments = paymentRepository.findByStatusOrderByCreatedAtAscIdAsc(
                    status != null ? status : PaymentStatus.PENDING_VERIFICATION);
        }
        return toPaymentResponses(payments);
    }

    /**
     * Recomputes an invoice's status from the net confirmed ledger (verified deposits minus reversals).
     * The invoice row is locked so concurrent verifications serialize on it.
     */
    private InvoiceStatus refreshInvoiceStatus(Long invoiceId) {
        Invoice invoice = invoiceRepository.findByIdForUpdate(invoiceId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found: " + invoiceId));

        BigDecimal netPaid = paymentRepository.sumAmountByInvoiceAndStatuses(invoiceId, PaymentStatus.LEDGER_STATUSES);
        InvoiceStatus status = deriveInvoiceStatus(invoice.getTotalAmount(), netPaid);
        if (invoice.getStatus() != status) {
            invoice.setStatus(status);
            invoiceRepository.save(invoice);
        }
        return status;
    }

    static InvoiceStatus deriveInvoiceStatus(BigDecimal totalAmount, BigDecimal netPaid) {
        BigDecimal paid = netPaid != null ? netPaid : BigDecimal.ZERO;
        if (paid.compareTo(totalAmount) >= 0) {
            return InvoiceStatus.PAID;
        }
        if (paid.signum() <= 0) {
            return InvoiceStatus.UNPAID;
        }
        return InvoiceStatus.PARTIALLY_PAID;
    }

    // =====================================================================================
    // Statement & reports
    // =====================================================================================

    @Transactional(readOnly = true)
    public StudentStatementResponse getStudentStatement(Long enrollmentId) {
        Enrollment enrollment = enrollmentRepository.findWithDetailsById(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));

        Map<Currency, BigDecimal> invoiced = new EnumMap<>(Currency.class);
        for (Object[] row : invoiceRepository.sumInvoicedByCurrency(enrollmentId)) {
            invoiced.put((Currency) row[0], toBigDecimal(row[1]));
        }

        Map<Currency, BigDecimal> verifiedPaid = new EnumMap<>(Currency.class);
        Map<Currency, BigDecimal> pending = new EnumMap<>(Currency.class);
        for (Object[] row : paymentRepository.sumByCurrencyAndStatus(enrollmentId)) {
            Currency currency = (Currency) row[0];
            PaymentStatus status = (PaymentStatus) row[1];
            BigDecimal amount = toBigDecimal(row[2]);
            if (PaymentStatus.LEDGER_STATUSES.contains(status)) {
                verifiedPaid.merge(currency, amount, BigDecimal::add);
            } else if (status == PaymentStatus.PENDING_VERIFICATION) {
                pending.merge(currency, amount, BigDecimal::add);
            }
        }

        List<Invoice> invoices = invoiceRepository.findByEnrollmentIdOrderByCurrencyAsc(enrollmentId);
        Map<Currency, Invoice> invoiceByCurrency = invoices.stream()
                .collect(Collectors.toMap(Invoice::getCurrency, Function.identity(), (a, b) -> a,
                        () -> new EnumMap<>(Currency.class)));

        List<CurrencyBalance> balances = new ArrayList<>();
        for (Currency currency : Currency.values()) {
            BigDecimal totalInvoiced = money(invoiced.getOrDefault(currency, ZERO));
            BigDecimal totalPaid = money(verifiedPaid.getOrDefault(currency, ZERO));
            BigDecimal totalPending = money(pending.getOrDefault(currency, ZERO));
            Invoice invoice = invoiceByCurrency.get(currency);

            balances.add(new CurrencyBalance(
                    currency,
                    totalInvoiced,
                    totalPaid,
                    totalPending,
                    totalInvoiced.subtract(totalPaid),
                    invoice != null ? invoice.getInvoiceNumber() : null,
                    invoice != null ? invoice.getStatus() : null,
                    invoice != null ? allocate(invoice, totalPaid) : List.of()
            ));
        }

        List<Payment> payments = paymentRepository.findByEnrollmentIdOrderByCreatedAtAscIdAsc(enrollmentId);
        List<Receipt> receipts = receiptRepository.findByPaymentEnrollmentIdOrderByIssuedAtAscIdAsc(enrollmentId);
        Map<Long, String> receiptByPayment = receipts.stream()
                .collect(Collectors.toMap(r -> r.getPayment().getId(), Receipt::getReceiptNumber));

        Student student = enrollment.getStudent();
        return new StudentStatementResponse(
                enrollment.getId(),
                student.getId(),
                student.getAdmissionNumber(),
                fullName(student),
                enrollment.getTerm().getName(),
                enrollment.getAcademicYear().getYearName(),
                enrollment.getSchoolClass().getDisplayName(),
                balances,
                invoices.stream().map(this::toInvoiceResponse).toList(),
                payments.stream().map(p -> toPaymentResponse(p, receiptByPayment.get(p.getId()))).toList(),
                receipts.stream().map(this::toReceiptResponse).toList(),
                OffsetDateTime.now(SCHOOL_ZONE)
        );
    }

    /** Waterfall allocation of net verified payments across invoice lines by priority_order. */
    private List<ItemAllocation> allocate(Invoice invoice, BigDecimal netPaid) {
        BigDecimal remaining = netPaid.signum() > 0 ? netPaid : ZERO;
        List<InvoiceItem> items = new ArrayList<>(invoice.getItems());
        items.sort(ITEM_ORDER);

        List<ItemAllocation> allocations = new ArrayList<>();
        for (InvoiceItem item : items) {
            BigDecimal allocated = remaining.min(item.getAmount());
            remaining = remaining.subtract(allocated);
            allocations.add(new ItemAllocation(
                    item.getItemCode(),
                    item.getDescription(),
                    item.getPriorityOrder(),
                    money(item.getAmount()),
                    money(allocated),
                    money(item.getAmount().subtract(allocated))
            ));
        }
        return allocations;
    }

    @Transactional(readOnly = true)
    public DailySummaryResponse getDailySummary(LocalDate date) {
        LocalDate day = date != null ? date : LocalDate.now(SCHOOL_ZONE);
        OffsetDateTime from = day.atStartOfDay(SCHOOL_ZONE).toOffsetDateTime();
        OffsetDateTime to = day.plusDays(1).atStartOfDay(SCHOOL_ZONE).toOffsetDateTime();

        Map<Currency, BigDecimal> gross = new EnumMap<>(Currency.class);
        Map<Currency, BigDecimal> reversals = new EnumMap<>(Currency.class);
        Map<Currency, Long> verifiedCount = new EnumMap<>(Currency.class);
        Map<Currency, Long> reversalCount = new EnumMap<>(Currency.class);
        Map<Currency, List<MethodBreakdown>> byMethod = new EnumMap<>(Currency.class);

        for (Object[] row : paymentRepository.summarizeConfirmedBetween(from, to, PaymentStatus.LEDGER_STATUSES)) {
            Currency currency = (Currency) row[0];
            PaymentMethod method = (PaymentMethod) row[1];
            long count = ((Number) row[2]).longValue();
            BigDecimal amount = money(toBigDecimal(row[3]));

            byMethod.computeIfAbsent(currency, c -> new ArrayList<>()).add(new MethodBreakdown(method, count, amount));
            if (method == PaymentMethod.REVERSAL) {
                reversals.merge(currency, amount, BigDecimal::add);
                reversalCount.merge(currency, count, Long::sum);
            } else {
                gross.merge(currency, amount, BigDecimal::add);
                verifiedCount.merge(currency, count, Long::sum);
            }
        }

        Map<Currency, Long> pendingCount = new EnumMap<>(Currency.class);
        Map<Currency, BigDecimal> pendingAmount = new EnumMap<>(Currency.class);
        for (Object[] row : paymentRepository.summarizeCapturedBetween(from, to, PaymentStatus.PENDING_VERIFICATION)) {
            Currency currency = (Currency) row[0];
            pendingCount.put(currency, ((Number) row[1]).longValue());
            pendingAmount.put(currency, money(toBigDecimal(row[2])));
        }

        List<CurrencyDailySummary> summaries = new ArrayList<>();
        for (Currency currency : Currency.values()) {
            BigDecimal g = gross.getOrDefault(currency, ZERO);
            BigDecimal r = reversals.getOrDefault(currency, ZERO);
            List<MethodBreakdown> methods = new ArrayList<>(byMethod.getOrDefault(currency, List.of()));
            methods.sort(Comparator.comparing(MethodBreakdown::paymentMethod));
            summaries.add(new CurrencyDailySummary(
                    currency,
                    g,
                    r,
                    money(g.add(r)),
                    verifiedCount.getOrDefault(currency, 0L),
                    reversalCount.getOrDefault(currency, 0L),
                    pendingCount.getOrDefault(currency, 0L),
                    pendingAmount.getOrDefault(currency, ZERO),
                    methods
            ));
        }

        return new DailySummaryResponse(day, SCHOOL_ZONE.getId(), summaries);
    }

    // =====================================================================================
    // Helpers
    // =====================================================================================

    private String nextInvoiceNumber(LocalDate issuedDate) {
        Long seq = invoiceRepository.nextInvoiceSequence();
        return String.format("INV-%d-%05d", issuedDate.getYear(), seq);
    }

    private String nextReceiptNumber(LocalDate issuedDate) {
        Long seq = receiptRepository.nextReceiptSequence();
        return String.format("REC-%d-%05d", issuedDate.getYear(), seq);
    }

    private User currentUserRef() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails user) {
            return userRepository.getReferenceById(user.getId());
        }
        throw new AccessDeniedException("An authenticated user is required for finance operations");
    }

    private static BigDecimal money(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal toBigDecimal(Object value) {
        if (value == null) {
            return ZERO;
        }
        if (value instanceof BigDecimal bd) {
            return bd;
        }
        return new BigDecimal(value.toString());
    }

    private static String normalizeReference(String reference) {
        return reference.trim().replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String invoiceKey(Long enrollmentId, Currency currency) {
        return enrollmentId + ":" + currency.name();
    }

    private static String describeFormLevel(Integer formLevel) {
        return formLevel == null ? "all forms" : "Form " + formLevel;
    }

    private static String fullName(Student s) {
        return (s.getMiddleName() != null && !s.getMiddleName().isBlank())
                ? s.getFirstName() + " " + s.getMiddleName() + " " + s.getLastName()
                : s.getFirstName() + " " + s.getLastName();
    }

    private static Map<String, String> sumInvoiceTotals(List<InvoiceResponse> invoices) {
        Map<Currency, BigDecimal> totals = new EnumMap<>(Currency.class);
        for (InvoiceResponse inv : invoices) {
            totals.merge(inv.currency(), inv.totalAmount(), BigDecimal::add);
        }
        Map<String, String> out = new LinkedHashMap<>();
        totals.forEach((c, v) -> out.put(c.code(), v.toPlainString()));
        return out;
    }

    private Map<String, Object> paymentAuditDetails(Payment p) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("enrollmentId", p.getEnrollment().getId());
        details.put("invoiceId", p.getInvoice() != null ? p.getInvoice().getId() : null);
        details.put("currency", p.getCurrency().code());
        details.put("amount", p.getAmount().toPlainString());
        details.put("paymentMethod", p.getPaymentMethod().name());
        details.put("bankReference", p.getBankReference());
        details.put("depositDate", p.getDepositDate() != null ? p.getDepositDate().toString() : null);
        details.put("status", p.getStatus().name());
        if (p.getExchangeRateSnapshot() != null) {
            details.put("exchangeRateSnapshot", p.getExchangeRateSnapshot().toPlainString());
        }
        return details;
    }

    private List<PaymentResponse> toPaymentResponses(List<Payment> payments) {
        if (payments.isEmpty()) {
            return List.of();
        }
        Map<Long, String> receiptByPayment = receiptRepository
                .findByPaymentIdIn(payments.stream().map(Payment::getId).toList())
                .stream()
                .collect(Collectors.toMap(r -> r.getPayment().getId(), Receipt::getReceiptNumber));
        return payments.stream()
                .map(p -> toPaymentResponse(p, receiptByPayment.get(p.getId())))
                .toList();
    }

    private FeeStructureResponse toFeeStructureResponse(FeeStructure f) {
        return new FeeStructureResponse(
                f.getId(),
                f.getAcademicYear().getId(),
                f.getAcademicYear().getYearName(),
                f.getTerm().getId(),
                f.getTerm().getName(),
                f.getFormLevel(),
                f.getCurrency(),
                f.getItemCode(),
                f.getDescription(),
                f.getAmount(),
                f.getPriorityOrder(),
                f.isActive(),
                f.getCreatedAt()
        );
    }

    private InvoiceResponse toInvoiceResponse(Invoice invoice) {
        List<InvoiceItemResponse> items = invoice.getItems().stream()
                .sorted(ITEM_ORDER)
                .map(item -> new InvoiceItemResponse(
                        item.getId(),
                        item.getFeeStructure() != null ? item.getFeeStructure().getId() : null,
                        item.getItemCode(),
                        item.getDescription(),
                        item.getAmount(),
                        item.getPriorityOrder()))
                .toList();
        return new InvoiceResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getEnrollment().getId(),
                invoice.getCurrency(),
                invoice.getTotalAmount(),
                invoice.getStatus(),
                invoice.getIssuedDate(),
                invoice.getDueDate(),
                items
        );
    }

    private PaymentResponse toPaymentResponse(Payment p, String receiptNumber) {
        return new PaymentResponse(
                p.getId(),
                p.getEnrollment().getId(),
                p.getInvoice() != null ? p.getInvoice().getId() : null,
                p.getInvoice() != null ? p.getInvoice().getInvoiceNumber() : null,
                p.getCurrency(),
                p.getAmount(),
                p.getPaymentMethod(),
                p.getBankName(),
                p.getBankReference(),
                p.getDepositDate(),
                p.getStatus(),
                p.getReversedPayment() != null ? p.getReversedPayment().getId() : null,
                p.getExchangeRateSnapshot(),
                p.getNotes(),
                p.getCapturedBy() != null ? p.getCapturedBy().getFullName() : null,
                p.getVerifiedBy() != null ? p.getVerifiedBy().getFullName() : null,
                p.getVerifiedAt(),
                p.getCreatedAt(),
                receiptNumber
        );
    }

    private ReceiptResponse toReceiptResponse(Receipt r) {
        Payment p = r.getPayment();
        return new ReceiptResponse(
                r.getId(),
                r.getReceiptNumber(),
                p.getId(),
                p.getCurrency(),
                p.getAmount(),
                p.getPaymentMethod(),
                p.getBankReference(),
                p.getStatus(),
                r.getIssuedAt(),
                r.getIssuedBy() != null ? r.getIssuedBy().getFullName() : null
        );
    }
}
