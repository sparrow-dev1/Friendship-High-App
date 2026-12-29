package com.friendshiphigh.paynow;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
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
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.CurrencyFeeSummary;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaymentReceiptItem;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowInitiateRequest;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowInitiateResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowStatusResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.PaynowWebhookResult;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.StudentOverviewResponse;
import com.friendshiphigh.paynow.dto.StudentPaynowDtos.SubjectPerformanceItem;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentRepository;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.Year;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PaynowStudentService {

    private static final String PAYNOW_INITIATE_URL = "https://www.paynow.co.zw/interface/initiatetransaction";
    private static final String PAYNOW_REMOTE_URL = "https://www.paynow.co.zw/interface/remotetransaction";
    private static final Set<String> VALID_METHODS = Set.of(
            "ECOCASH", "ONEMONEY", "INNBUCKS", "ZIMSWITCH", "VISA_MASTERCARD"
    );

    @Value("${paynow.integration-id:}")
    private String paynowIntegrationId;

    @Value("${paynow.integration-key:}")
    private String paynowIntegrationKey;

    @Value("${paynow.result-url:http://localhost:8080/api/v1/payments/paynow/webhook}")
    private String paynowResultUrl;

    @Value("${paynow.return-url:http://localhost:8080/api/v1/payments/paynow/return}")
    private String paynowReturnUrl;

    private final EnrollmentRepository enrollmentRepository;
    private final StudentRepository studentRepository;
    private final UserRepository userRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final ReceiptRepository receiptRepository;
    private final PaynowTransactionRepository paynowTransactionRepository;
    private final RoleNotificationRepository roleNotificationRepository;
    private final AuditService auditService;

    // ------------------------------------------------------------------ Student / Parent Scoped Overview

    @Transactional(readOnly = true)
    public StudentOverviewResponse getStudentOverview(Long actorUserId) {
        User actor = userRepository.findWithRolesById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        Enrollment enrollment = resolveScopedEnrollment(actor).orElse(null);
        if (enrollment == null) {
            return new StudentOverviewResponse(
                    null, "UNLINKED", actor.getFullName(), "Not Enrolled", "Current Term",
                    0, 0, 0, 0,
                    new CurrencyFeeSummary("USD", BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO),
                    new CurrencyFeeSummary("ZiG", BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO),
                    List.of(), List.of()
            );
        }

        Student student = enrollment.getStudent();
        Long enrollmentId = enrollment.getId();

        // Attendance %
        int totalDays = (int) attendanceRecordRepository.countByEnrollmentId(enrollmentId);
        int presentDays = (int) attendanceRecordRepository.countByEnrollmentIdAndStatusIn(
                enrollmentId, List.of(AttendanceStatus.PRESENT, AttendanceStatus.LATE));
        int attendancePct = totalDays > 0 ? (int) Math.round((presentDays * 100.0) / totalDays) : 100;

        // Subject marks breakdown & term average
        List<Assessment> termAssessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(
                enrollment.getTerm().getId()).stream()
                .filter(a -> a.getSchoolClass().getId().equals(enrollment.getSchoolClass().getId()))
                .toList();

        Map<String, List<Double>> pctsBySubjectKey = new LinkedHashMap<>();
        Map<String, String> subjectNameByCode = new HashMap<>();
        if (!termAssessments.isEmpty()) {
            List<Long> assessmentIds = termAssessments.stream().map(Assessment::getId).toList();
            for (StudentMark sm : studentMarkRepository.findByAssessmentIdIn(assessmentIds)) {
                if (!sm.getEnrollment().getId().equals(enrollmentId) || sm.isAbsent() || sm.getRawScore() == null) {
                    continue;
                }
                Assessment a = sm.getAssessment();
                if (a.getMaxScore() == null || a.getMaxScore().compareTo(BigDecimal.ZERO) <= 0) {
                    continue;
                }
                double pct = sm.getRawScore()
                        .multiply(BigDecimal.valueOf(100))
                        .divide(a.getMaxScore(), 2, RoundingMode.HALF_UP)
                        .doubleValue();
                String code = a.getSubject().getCode() != null
                        ? a.getSubject().getCode().toUpperCase(Locale.ROOT)
                        : a.getSubject().getName();
                subjectNameByCode.putIfAbsent(code, a.getSubject().getName());
                pctsBySubjectKey.computeIfAbsent(code, k -> new ArrayList<>()).add(Math.min(100.0, pct));
            }
        }

        List<SubjectPerformanceItem> subjectMarks = new ArrayList<>();
        double avgSum = 0;
        for (Map.Entry<String, List<Double>> e : pctsBySubjectKey.entrySet()) {
            double avg = e.getValue().stream().mapToDouble(Double::doubleValue).average().orElse(0);
            int rounded = (int) Math.round(avg);
            avgSum += rounded;
            subjectMarks.add(new SubjectPerformanceItem(
                    e.getKey(),
                    subjectNameByCode.getOrDefault(e.getKey(), e.getKey()),
                    rounded,
                    gradeForPct(rounded)
            ));
        }
        int termAveragePct = subjectMarks.isEmpty() ? 0 : (int) Math.round(avgSum / subjectMarks.size());

        // Isolated USD & ZiG Fee Summaries (NEVER mixed)
        Map<Currency, BigDecimal> billedByCurrency = new HashMap<>();
        for (Object[] row : invoiceRepository.sumInvoicedByCurrency(enrollmentId)) {
            billedByCurrency.put((Currency) row[0], (BigDecimal) row[1]);
        }

        Map<Currency, BigDecimal> paidByCurrency = new HashMap<>();
        for (Object[] row : paymentRepository.sumByCurrencyAndStatus(enrollmentId)) {
            Currency c = (Currency) row[0];
            PaymentStatus st = (PaymentStatus) row[1];
            BigDecimal amt = (BigDecimal) row[2];
            if (st == PaymentStatus.VERIFIED || st == PaymentStatus.REVERSED) {
                paidByCurrency.merge(c, amt, BigDecimal::add);
            }
        }

        CurrencyFeeSummary usdFees = buildCurrencySummary(
                Currency.USD,
                billedByCurrency.getOrDefault(Currency.USD, BigDecimal.ZERO),
                paidByCurrency.getOrDefault(Currency.USD, BigDecimal.ZERO)
        );
        CurrencyFeeSummary zigFees = buildCurrencySummary(
                Currency.ZiG,
                billedByCurrency.getOrDefault(Currency.ZiG, BigDecimal.ZERO),
                paidByCurrency.getOrDefault(Currency.ZiG, BigDecimal.ZERO)
        );

        // Recent receipts & Paynow POPs
        List<PaymentReceiptItem> recentReceipts = new ArrayList<>();
        Set<String> seenReceiptNums = new java.util.HashSet<>();

        for (PaynowTransaction tx : paynowTransactionRepository.findByStudentIdOrderByCreatedAtDesc(student.getId())) {
            if (tx.getReceiptNumber() != null) {
                seenReceiptNums.add(tx.getReceiptNumber());
            }
            recentReceipts.add(new PaymentReceiptItem(
                    tx.getReference(),
                    tx.getReceiptNumber(),
                    tx.getCurrency(),
                    tx.getAmount(),
                    tx.getPaymentMethod(),
                    tx.getStatus(),
                    tx.getPaynowReference(),
                    tx.getPaidAt() != null ? tx.getPaidAt() : tx.getCreatedAt()
            ));
        }

        for (Receipt r : receiptRepository.findByPaymentEnrollmentIdOrderByIssuedAtAscIdAsc(enrollmentId)) {
            if (seenReceiptNums.contains(r.getReceiptNumber())) {
                continue;
            }
            Payment p = r.getPayment();
            recentReceipts.add(new PaymentReceiptItem(
                    p.getBankReference() != null ? p.getBankReference() : r.getReceiptNumber(),
                    r.getReceiptNumber(),
                    p.getCurrency().name(),
                    p.getAmount(),
                    p.getPaymentMethod().name(),
                    "PAID",
                    p.getBankReference(),
                    r.getIssuedAt()
            ));
        }

        recentReceipts.sort(Comparator.comparing(
                PaymentReceiptItem::timestamp,
                Comparator.nullsLast(Comparator.reverseOrder())
        ));

        return new StudentOverviewResponse(
                student.getId(),
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                enrollment.getSchoolClass().getDisplayName(),
                enrollment.getTerm().getName(),
                termAveragePct,
                attendancePct,
                presentDays,
                totalDays,
                usdFees,
                zigFees,
                subjectMarks,
                recentReceipts.stream().limit(20).toList()
        );
    }

    // ------------------------------------------------------------------ Paynow: Initiate Payment

    @Transactional
    public PaynowInitiateResponse initiatePaynow(PaynowInitiateRequest request, Long actorUserId) {
        User actor = userRepository.findWithRolesById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        Currency currency = parseCurrency(request.currency());
        String method = normalizeMethod(request.method());

        // Resolve scoped enrollment (strictly own / linked child for STUDENT/PARENT)
        Enrollment scopedEnrollment = resolveScopedEnrollmentForPayment(actor, request.studentId());
        Student student = scopedEnrollment != null ? scopedEnrollment.getStudent() : null;

        String reference = "FHS-PN-" + Year.now().getValue() + "-"
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);

        PaynowTransaction tx = PaynowTransaction.builder()
                .reference(reference)
                .student(student)
                .enrollment(scopedEnrollment)
                .studentFullName(request.studentFullName().trim())
                .studentCode(request.studentId().trim())
                .className(request.className().trim())
                .currency(currency.name())
                .amount(request.amount().setScale(2, RoundingMode.HALF_UP))
                .paymentMethod(method)
                .phoneOrEmail(request.phoneOrEmail().trim())
                .status("PENDING")
                .initiatedBy(actor)
                .build();

        boolean hasLivePaynowConfig = paynowIntegrationId != null && !paynowIntegrationId.isBlank()
                && paynowIntegrationKey != null && !paynowIntegrationKey.isBlank();

        String redirectUrl = null;
        String pollUrl = null;
        String instructions;

        if (hasLivePaynowConfig) {
            Map<String, String> paynowResp = callPaynowGateway(tx, method);
            String pnStatus = paynowResp.getOrDefault("status", "");
            if (!"Ok".equalsIgnoreCase(pnStatus)) {
                String pnErr = paynowResp.getOrDefault("error", "Paynow rejected the initiation request");
                throw new BadRequestException("Paynow error: " + pnErr);
            }
            pollUrl = paynowResp.get("pollurl");
            redirectUrl = paynowResp.get("browserurl");
            tx.setPollUrl(pollUrl);
            tx.setRedirectUrl(redirectUrl);
            tx.setPaynowReference(paynowResp.get("paynowreference"));
            instructions = isMobileMoney(method)
                    ? "Check your phone (" + tx.getPhoneOrEmail() + ") and enter your PIN to approve "
                    + currency.name() + " " + tx.getAmount() + "."
                    : "Complete payment on the Paynow checkout page to receive your digital POP.";
        } else {
            instructions = "Paynow sandbox mode active (set PAYNOW_INTEGRATION_ID & PAYNOW_INTEGRATION_KEY for live gateway). Reference "
                    + reference + " is PENDING webhook confirmation.";
        }

        PaynowTransaction saved = paynowTransactionRepository.save(tx);

        auditService.log("PAYNOW_PAYMENT_INITIATED", "paynow_transactions", saved.getId().toString(),
                Map.of(
                        "reference", saved.getReference(),
                        "currency", saved.getCurrency(),
                        "amount", saved.getAmount().toPlainString(),
                        "method", saved.getPaymentMethod(),
                        "sandbox", !hasLivePaynowConfig
                ));

        return new PaynowInitiateResponse(
                saved.getReference(),
                saved.getStatus(),
                saved.getCurrency(),
                saved.getAmount(),
                saved.getPaymentMethod(),
                redirectUrl,
                pollUrl,
                !hasLivePaynowConfig,
                instructions
        );
    }

    // ------------------------------------------------------------------ Paynow: Server-to-Server Webhook (Single DB Transaction)

    @Transactional
    public PaynowWebhookResult handleWebhook(Map<String, String> payload) {
        String reference = firstNonBlank(payload.get("reference"), payload.get("Reference"));
        String statusRaw = firstNonBlank(payload.get("status"), payload.get("Status"));
        String paynowRef = firstNonBlank(payload.get("paynowreference"), payload.get("PaynowReference"));
        String providedHash = firstNonBlank(payload.get("hash"), payload.get("Hash"));

        if (reference == null || statusRaw == null) {
            throw new BadRequestException("Missing required Paynow webhook fields: reference and status");
        }

        // Strictly verify Paynow SHA-512 hash whenever integration key is configured
        if (paynowIntegrationKey != null && !paynowIntegrationKey.isBlank()) {
            if (providedHash == null || !verifyPaynowHash(payload, providedHash, paynowIntegrationKey)) {
                throw new BadRequestException("Invalid Paynow webhook signature hash");
            }
        }

        PaynowTransaction tx = paynowTransactionRepository.findByReferenceForUpdate(reference)
                .orElseThrow(() -> new ResourceNotFoundException("Paynow transaction not found: " + reference));

        // Idempotent: if already PAID, return existing receipt without double-crediting
        if ("PAID".equalsIgnoreCase(tx.getStatus())) {
            return new PaynowWebhookResult(tx.getReference(), tx.getStatus(), tx.getReceiptNumber(), false, false);
        }

        String normalizedStatus = statusRaw.trim().toUpperCase(Locale.ROOT);
        if (!"PAID".equals(normalizedStatus)) {
            if ("CANCELLED".equals(normalizedStatus) || "DISPUTED".equals(normalizedStatus)) {
                tx.setStatus("CANCELLED");
            } else if ("FAILED".equals(normalizedStatus)) {
                tx.setStatus("FAILED");
            }
            if (paynowRef != null) {
                tx.setPaynowReference(paynowRef);
            }
            paynowTransactionRepository.save(tx);
            return new PaynowWebhookResult(tx.getReference(), tx.getStatus(), null, false, false);
        }

        // ---- STATUS == PAID: Execute ALL 4 atomic updates inside this single @Transactional method ----

        OffsetDateTime now = OffsetDateTime.now();
        Currency currency = Currency.valueOf(tx.getCurrency());
        String effectivePaynowRef = (paynowRef != null && !paynowRef.isBlank()) ? paynowRef : tx.getReference();

        // 1. Flip PENDING -> PAID & lock Paynow reference
        tx.setStatus("PAID");
        tx.setPaynowReference(effectivePaynowRef);
        tx.setPaidAt(now);

        // 2. Generate sequential POP/Receipt number
        Long seq = receiptRepository.nextReceiptSequence();
        String receiptNumber = String.format("POP-%d-%05d", Year.now().getValue(), seq);
        tx.setReceiptNumber(receiptNumber);

        // 3. Update student's isolated USD or ZiG ledger balance + issue Receipt row
        boolean ledgerUpdated = false;
        if (tx.getEnrollment() != null) {
            Enrollment enrollment = tx.getEnrollment();
            Optional<Invoice> invoiceOpt = invoiceRepository.findByEnrollmentIdAndCurrency(enrollment.getId(), currency);
            Invoice invoice = invoiceOpt.orElse(null);

            PaymentMethod mappedMethod = mapToLedgerMethod(tx.getPaymentMethod());
            String uniqueBankRef = "PN-" + effectivePaynowRef;
            if (paymentRepository.existsByBankReference(uniqueBankRef)) {
                uniqueBankRef = tx.getReference();
            }

            Payment payment = Payment.builder()
                    .schoolId(tx.getSchoolId())
                    .enrollment(enrollment)
                    .invoice(invoice)
                    .currency(currency)
                    .amount(tx.getAmount())
                    .paymentMethod(mappedMethod)
                    .bankName("Paynow (" + tx.getPaymentMethod() + ")")
                    .bankReference(uniqueBankRef)
                    .depositDate(LocalDate.now())
                    .status(PaymentStatus.VERIFIED)
                    .notes("Paynow POP " + receiptNumber + " | Ref: " + tx.getReference())
                    .capturedBy(tx.getInitiatedBy())
                    .verifiedBy(tx.getInitiatedBy())
                    .verifiedAt(now)
                    .build();
            Payment savedPayment = paymentRepository.save(payment);
            tx.setPayment(savedPayment);

            Receipt receipt = Receipt.builder()
                    .schoolId(tx.getSchoolId())
                    .receiptNumber(receiptNumber)
                    .payment(savedPayment)
                    .issuedBy(tx.getInitiatedBy())
                    .issuedAt(now)
                    .build();
            receiptRepository.save(receipt);

            // Recompute isolated invoice status if an invoice exists for this currency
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
            ledgerUpdated = true;
        }

        paynowTransactionRepository.save(tx);

        // 4. Send instant POP notifications to BOTH HEAD (Mrs Magwere) AND BURSAR (Accountant)
        String notifTitle = "Paynow POP Received · " + tx.getCurrency() + " " + tx.getAmount();
        String notifMessage = tx.getStudentFullName() + " (" + tx.getStudentCode() + ", " + tx.getClassName()
                + ") paid " + tx.getCurrency() + " " + tx.getAmount() + " via " + tx.getPaymentMethod()
                + ". Receipt/POP: " + receiptNumber + " (Ref: " + effectivePaynowRef + ").";

        roleNotificationRepository.saveAll(List.of(
                RoleNotification.builder()
                        .schoolId(tx.getSchoolId())
                        .targetRole("HEAD")
                        .title(notifTitle)
                        .message(notifMessage)
                        .reference(tx.getReference())
                        .receiptNumber(receiptNumber)
                        .currency(tx.getCurrency())
                        .amount(tx.getAmount())
                        .build(),
                RoleNotification.builder()
                        .schoolId(tx.getSchoolId())
                        .targetRole("ACCOUNTANT")
                        .title(notifTitle)
                        .message(notifMessage)
                        .reference(tx.getReference())
                        .receiptNumber(receiptNumber)
                        .currency(tx.getCurrency())
                        .amount(tx.getAmount())
                        .build()
        ));

        auditService.log("PAYNOW_PAYMENT_CONFIRMED", "paynow_transactions", tx.getId().toString(),
                Map.of(
                        "reference", tx.getReference(),
                        "paynowReference", effectivePaynowRef,
                        "receiptNumber", receiptNumber,
                        "currency", tx.getCurrency(),
                        "amount", tx.getAmount().toPlainString(),
                        "notifiedRoles", "HEAD,ACCOUNTANT"
                ));

        return new PaynowWebhookResult(tx.getReference(), "PAID", receiptNumber, ledgerUpdated, true);
    }

    // ------------------------------------------------------------------ Paynow: Poll Status

    @Transactional(readOnly = true)
    public PaynowStatusResponse getPaynowStatus(String reference, Long actorUserId) {
        PaynowTransaction tx = paynowTransactionRepository.findByReference(reference)
                .orElseThrow(() -> new ResourceNotFoundException("Paynow transaction not found: " + reference));
        User actor = userRepository.findWithRolesById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        boolean isPrivileged = actor.getRoles().stream()
                .map(Role::getName)
                .anyMatch(r -> "HEAD".equalsIgnoreCase(r)
                        || "ACCOUNTANT".equalsIgnoreCase(r)
                        || "BURSAR".equalsIgnoreCase(r)
                        || "ACCOUNTS_CLERK".equalsIgnoreCase(r));
        if (!isPrivileged && !tx.getInitiatedBy().getId().equals(actorUserId)) {
            throw new AccessDeniedException("You do not have permission to view this payment status.");
        }

        return new PaynowStatusResponse(
                tx.getReference(),
                tx.getStatus(),
                tx.getCurrency(),
                tx.getAmount(),
                tx.getPaymentMethod(),
                tx.getStudentFullName(),
                tx.getStudentCode(),
                tx.getClassName(),
                tx.getPaynowReference(),
                tx.getReceiptNumber(),
                tx.getPaidAt(),
                tx.getCreatedAt()
        );
    }

    // ------------------------------------------------------------------ Helpers

    private Optional<Enrollment> resolveScopedEnrollment(User actor) {
        List<Enrollment> studentEnrollments = enrollmentRepository.findByStudentUserIdOrderByEnrolledDateDesc(actor.getId());
        if (!studentEnrollments.isEmpty()) {
            return Optional.of(studentEnrollments.get(0));
        }
        List<Enrollment> guardianEnrollments = enrollmentRepository.findByGuardianUserId(actor.getId());
        if (!guardianEnrollments.isEmpty()) {
            return Optional.of(guardianEnrollments.get(0));
        }
        return Optional.empty();
    }

    private Enrollment resolveScopedEnrollmentForPayment(User actor, String studentCodeInput) {
        List<Enrollment> allowed = new ArrayList<>();
        allowed.addAll(enrollmentRepository.findByStudentUserIdOrderByEnrolledDateDesc(actor.getId()));
        allowed.addAll(enrollmentRepository.findByGuardianUserId(actor.getId()));

        boolean isPortalOnly = actor.getRoles().stream()
                .map(Role::getName)
                .allMatch(r -> "STUDENT".equalsIgnoreCase(r) || "PARENT".equalsIgnoreCase(r));

        if (!allowed.isEmpty()) {
            for (Enrollment e : allowed) {
                if (e.getStudent().getAdmissionNumber().equalsIgnoreCase(studentCodeInput.trim())
                        || e.getStudent().getId().toString().equals(studentCodeInput.trim())) {
                    return e;
                }
            }
            if (isPortalOnly) {
                // Strictly bind portal users to their own linked student record
                return allowed.get(0);
            }
        }

        if (isPortalOnly) {
            return null;
        }

        // Staff/testing fallback by admission number
        return studentRepository.findByAdmissionNumber(studentCodeInput.trim())
                .flatMap(s -> enrollmentRepository.findByStudentIdOrderByEnrolledDateDesc(s.getId()).stream().findFirst())
                .orElse(null);
    }

    private Map<String, String> callPaynowGateway(PaynowTransaction tx, String method) {
        try {
            LinkedHashMap<String, String> fields = new LinkedHashMap<>();
            fields.put("id", paynowIntegrationId.trim());
            fields.put("reference", tx.getReference());
            fields.put("amount", tx.getAmount().toPlainString());
            fields.put("additionalinfo", "FHS Fees " + tx.getCurrency() + " - " + tx.getStudentFullName() + " (" + tx.getStudentCode() + ")");
            fields.put("returnurl", paynowReturnUrl);
            fields.put("resulturl", paynowResultUrl);
            fields.put("authemail", tx.getPhoneOrEmail().contains("@") ? tx.getPhoneOrEmail() : "fees@friendshiphigh.ac.zw");
            fields.put("status", "Message");

            String targetUrl = PAYNOW_INITIATE_URL;
            if (isMobileMoney(method)) {
                targetUrl = PAYNOW_REMOTE_URL;
                fields.put("phone", tx.getPhoneOrEmail());
                fields.put("method", method.toLowerCase(Locale.ROOT));
            }
            fields.put("hash", computePaynowHash(fields.values(), paynowIntegrationKey));

            StringBuilder body = new StringBuilder();
            for (Map.Entry<String, String> e : fields.entrySet()) {
                if (!body.isEmpty()) body.append('&');
                body.append(URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8))
                        .append('=')
                        .append(URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8));
            }

            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(targetUrl))
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(body.toString()))
                    .build();

            HttpResponse<String> resp = client.send(httpReq, HttpResponse.BodyHandlers.ofString());
            return parseUrlEncoded(resp.body());
        } catch (Exception ex) {
            throw new BadRequestException("Unable to reach Paynow gateway: " + ex.getMessage());
        }
    }

    private static boolean verifyPaynowHash(Map<String, String> params, String providedHash, String key) {
        List<String> values = new ArrayList<>();
        for (Map.Entry<String, String> e : params.entrySet()) {
            if (!"hash".equalsIgnoreCase(e.getKey()) && e.getValue() != null) {
                values.add(e.getValue());
            }
        }
        String expected = computePaynowHash(values, key);
        return expected.equalsIgnoreCase(providedHash.trim());
    }

    private static String computePaynowHash(Iterable<String> values, String key) {
        try {
            StringBuilder sb = new StringBuilder();
            for (String v : values) {
                if (v != null) sb.append(v);
            }
            sb.append(key.trim());
            MessageDigest md = MessageDigest.getInstance("SHA-512");
            byte[] digest = md.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).toUpperCase(Locale.ROOT);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-512 unavailable", ex);
        }
    }

    private static Map<String, String> parseUrlEncoded(String body) {
        Map<String, String> out = new LinkedHashMap<>();
        if (body == null || body.isBlank()) return out;
        for (String pair : body.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                String k = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
                String v = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
                out.put(k, v);
            }
        }
        return out;
    }

    private static CurrencyFeeSummary buildCurrencySummary(Currency currency, BigDecimal billed, BigDecimal paid) {
        BigDecimal safeBilled = billed != null ? billed.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal safePaid = paid != null ? paid.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal due = safeBilled.subtract(safePaid);
        if (due.compareTo(BigDecimal.ZERO) < 0) due = BigDecimal.ZERO;
        return new CurrencyFeeSummary(currency.name(), safeBilled, safePaid, due);
    }

    private static Currency parseCurrency(String raw) {
        if ("USD".equalsIgnoreCase(raw.trim())) return Currency.USD;
        if ("ZIG".equalsIgnoreCase(raw.trim())) return Currency.ZiG;
        throw new BadRequestException("Currency must be strictly USD or ZiG");
    }

    private static String normalizeMethod(String raw) {
        String norm = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('/', '_');
        if (!VALID_METHODS.contains(norm)) {
            throw new BadRequestException("Unsupported payment method: " + raw);
        }
        return norm;
    }

    private static boolean isMobileMoney(String method) {
        return "ECOCASH".equals(method) || "ONEMONEY".equals(method) || "INNBUCKS".equals(method);
    }

    private static PaymentMethod mapToLedgerMethod(String method) {
        return switch (method) {
            case "ECOCASH", "ONEMONEY", "INNBUCKS" -> PaymentMethod.ECOCASH;
            case "ZIMSWITCH" -> PaymentMethod.ZIPIT;
            default -> PaymentMethod.POS_SWIPE;
        };
    }

    private static String gradeForPct(int pct) {
        if (pct >= 75) return "A";
        if (pct >= 65) return "B";
        if (pct >= 50) return "C";
        if (pct >= 40) return "D";
        return "U";
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a.trim();
        if (b != null && !b.isBlank()) return b.trim();
        return null;
    }
}
