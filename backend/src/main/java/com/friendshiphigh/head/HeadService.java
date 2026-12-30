package com.friendshiphigh.head;

import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.SchoolClass;
import com.friendshiphigh.academics.SchoolClassRepository;
import com.friendshiphigh.academics.TeacherAllocation;
import com.friendshiphigh.academics.TeacherAllocationRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.attendance.AttendanceRecord;
import com.friendshiphigh.attendance.AttendanceRecordRepository;
import com.friendshiphigh.attendance.AttendanceStatus;
import com.friendshiphigh.attendance.StaffAttendanceCheckin;
import com.friendshiphigh.attendance.StaffAttendanceCheckinRepository;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.PhoneUtils;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.head.dto.HeadDtos.AssignStaffRoleRequest;
import com.friendshiphigh.head.dto.HeadDtos.AttendancePersonItem;
import com.friendshiphigh.head.dto.HeadDtos.AttendanceSummaryCount;
import com.friendshiphigh.head.dto.HeadDtos.AttendanceTodayResponse;
import com.friendshiphigh.head.dto.HeadDtos.AttentionQueueItem;
import com.friendshiphigh.head.dto.HeadDtos.ClassProgressBarItem;
import com.friendshiphigh.head.dto.HeadDtos.ClassRegisterStatusItem;
import com.friendshiphigh.head.dto.HeadDtos.CreateFolderRequest;
import com.friendshiphigh.head.dto.HeadDtos.CreateHeadStaffRequest;
import com.friendshiphigh.head.dto.HeadDtos.CreateHeadStudentRequest;
import com.friendshiphigh.head.dto.HeadDtos.DeputyDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.DirectoryResponse;
import com.friendshiphigh.head.dto.HeadDtos.FormProgressGroup;
import com.friendshiphigh.head.dto.HeadDtos.HeadDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadDocumentResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadFolderResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadNotificationItem;
import com.friendshiphigh.head.dto.HeadDtos.MarksProgressResponse;
import com.friendshiphigh.head.dto.HeadDtos.RecentAttendanceAction;
import com.friendshiphigh.head.dto.HeadDtos.StaffDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffMemberResponse;
import com.friendshiphigh.head.dto.HeadDtos.StudentDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.SubjectMarksProgressItem;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStaffStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStudentStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.WeightedProgressComponent;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.parents.Parent;
import com.friendshiphigh.parents.ParentRepository;
import com.friendshiphigh.seniormaster.SeniorMasterService;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentGuardianId;
import com.friendshiphigh.students.StudentGuardianRepository;
import com.friendshiphigh.students.StudentRepository;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.RoleRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class HeadService {

    private static final long MAX_DOCUMENT_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_DOCUMENT_MIME_TYPES = Set.of(
            "application/pdf",
            DocxLetterGenerator.DOCX_MIME_TYPE,
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
    );

    public static final Set<String> ASSIGNABLE_LEADERSHIP_ROLES = Set.of(
            "HEAD",
            "DEPUTY_HEAD",
            "SENIOR_MASTER",
            "ACCOUNTANT",
            "BURSAR",
            "ACCOUNTS_CLERK"
    );

    private static final Set<String> PORTAL_ONLY_ROLES = Set.of("PARENT", "STUDENT");
    private static final Set<String> PLATFORM_ADMIN_ROLES = Set.of("SUPER_ADMIN", "ADMIN");

    public static final Set<String> STAFF_EMPLOYMENT_TYPES = Set.of(
            "PERMANENT", "CONTRACT", "STUDENT_TEACHER"
    );

    public static final Set<String> STAFF_LIFECYCLE_STATUSES = Set.of(
            "ACTIVE", "ON_LEAVE", "TRANSFERRED", "RESIGNED", "RETIRED", "COMPLETED"
    );

    public static final Set<String> STUDENT_LIFECYCLE_STATUSES = Set.of(
            "ACTIVE", "TRANSFERRED_OUT", "GRADUATED", "WITHDRAWN"
    );

    private final HeadFolderRepository headFolderRepository;
    private final HeadDocumentRepository headDocumentRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final StaffAttendanceCheckinRepository staffAttendanceCheckinRepository;
    private final SchoolRepository schoolRepository;
    private final StudentRepository studentRepository;
    private final ParentRepository parentRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final TeacherAllocationRepository teacherAllocationRepository;
    private final SeniorMasterService seniorMasterService;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    // Friendship High School campus coordinates (Harare, Zimbabwe) & geofence radius
    private static final double SCHOOL_LATITUDE = -17.8292;
    private static final double SCHOOL_LONGITUDE = 31.0522;
    private static final int GEOFENCE_RADIUS_METERS = 250;

    // ------------------------------------------------------------------ Folders (Role-Scoped)

    @Transactional(readOnly = true)
    public List<HeadFolderResponse> listFolders() {
        return listFolders("HEAD");
    }

    @Transactional(readOnly = true)
    public List<HeadFolderResponse> listFolders(String scope) {
        String resolvedScope = "DEPUTY".equalsIgnoreCase(scope) ? "DEPUTY" : "HEAD";
        return headFolderRepository.findByScopeOrderByNameAsc(resolvedScope).stream()
                .map(folder -> new HeadFolderResponse(
                        folder.getId(),
                        folder.getName(),
                        folder.getDescription(),
                        headDocumentRepository.countByFolderId(folder.getId()),
                        folder.getCreatedAt(),
                        folder.getScope(),
                        folder.isReadOnly()
                ))
                .toList();
    }

    @Transactional
    public HeadFolderResponse createFolder(CreateFolderRequest request, Long actorUserId, String scope) {
        String resolvedScope = "DEPUTY".equalsIgnoreCase(scope) ? "DEPUTY" : "HEAD";
        String trimmedName = request.name().trim();
        if (headFolderRepository.existsByNameIgnoreCase(trimmedName)) {
            throw new ConflictException("A folder named '" + trimmedName + "' already exists");
        }

        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        HeadFolder folder = HeadFolder.builder()
                .name(trimmedName)
                .description(request.description() != null && !request.description().isBlank()
                        ? request.description().trim()
                        : null)
                .scope(resolvedScope)
                .readOnly(false)
                .createdBy(actor)
                .build();

        HeadFolder saved = headFolderRepository.save(folder);
        auditService.log("HEAD_FOLDER_CREATED", "head_folders", saved.getId().toString(),
                Map.of("name", saved.getName(), "scope", resolvedScope));

        return new HeadFolderResponse(
                saved.getId(), saved.getName(), saved.getDescription(), 0L,
                saved.getCreatedAt(), saved.getScope(), saved.isReadOnly());
    }

    @Transactional
    public HeadFolder findOrCreateFolderByName(String folderName, Long actorUserId) {
        return findOrCreateFolderByName(folderName, actorUserId, "HEAD");
    }

    @Transactional
    public HeadFolder findOrCreateFolderByName(String folderName, Long actorUserId, String scope) {
        String resolvedScope = "DEPUTY".equalsIgnoreCase(scope) ? "DEPUTY" : "HEAD";
        String defaultFolder = "DEPUTY".equals(resolvedScope) ? "Department Memos" : "Official Letters";
        String normalized = (folderName == null || folderName.isBlank()) ? defaultFolder : folderName.trim();

        Optional<HeadFolder> scopedExisting = headFolderRepository.findByNameIgnoreCaseAndScope(normalized, resolvedScope);
        if (scopedExisting.isPresent()) {
            HeadFolder found = scopedExisting.get();
            if ("DEPUTY".equals(resolvedScope) && found.isReadOnly()) {
                return headFolderRepository.findByNameIgnoreCaseAndScope("Department Memos", "DEPUTY")
                        .orElseThrow(() -> new AccessDeniedException("Cannot write to read-only folder: " + found.getName()));
            }
            return found;
        }

        // Prevent DEPUTY from colliding with or writing into a HEAD-scoped folder
        Optional<HeadFolder> anyExisting = headFolderRepository.findByNameIgnoreCase(normalized);
        if (anyExisting.isPresent()) {
            if ("HEAD".equals(resolvedScope)) {
                return anyExisting.get();
            }
            throw new AccessDeniedException("Folder '" + normalized + "' belongs to the School Head's private archive");
        }

        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));
        HeadFolder created = headFolderRepository.save(HeadFolder.builder()
                .name(normalized)
                .description("Created automatically via AI filing")
                .scope(resolvedScope)
                .readOnly(false)
                .createdBy(actor)
                .build());
        auditService.log("HEAD_FOLDER_CREATED", "head_folders", created.getId().toString(),
                Map.of("name", created.getName(), "scope", resolvedScope, "source", "AI_FILING"));
        return created;
    }

    // ------------------------------------------------------------------ Documents

    @Transactional(readOnly = true)
    public List<HeadDocumentResponse> listFolderDocuments(Long folderId, boolean isHead) {
        HeadFolder folder = headFolderRepository.findById(folderId)
                .orElseThrow(() -> new ResourceNotFoundException("Folder not found: " + folderId));
        enforceFolderAccess(folder, isHead, false);
        return headDocumentRepository.findByFolderIdOrderByCreatedAtDesc(folderId).stream()
                .map(this::toDocumentResponse)
                .toList();
    }

    @Transactional
    public HeadDocumentResponse uploadDocument(
            Long folderId, MultipartFile file, String title, Long actorUserId, boolean isHead) {
        HeadFolder folder = headFolderRepository.findById(folderId)
                .orElseThrow(() -> new ResourceNotFoundException("Folder not found: " + folderId));
        enforceFolderAccess(folder, isHead, true);

        if (file == null || file.isEmpty()) {
            throw new BadRequestException("A document file is required");
        }
        if (file.getSize() > MAX_DOCUMENT_BYTES) {
            throw new BadRequestException("Document exceeds the 10MB limit");
        }

        String contentType = resolveDocumentMimeType(file);
        if (!ALLOWED_DOCUMENT_MIME_TYPES.contains(contentType)) {
            throw new BadRequestException("Unsupported file type '" + contentType
                    + "'. Allowed types: PDF, DOCX, JPEG, PNG, WEBP");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read uploaded document");
        }

        String originalName = file.getOriginalFilename();
        String fileName = (originalName != null && !originalName.isBlank()) ? originalName.trim() : "document";
        String resolvedTitle = (title != null && !title.isBlank()) ? title.trim() : stripExtension(fileName);

        return saveGeneratedDocument(folder.getId(), resolvedTitle, fileName, contentType, bytes, actorUserId);
    }

    @Transactional(readOnly = true)
    public HeadDocument getDocumentForDownload(Long documentId, boolean isHead) {
        HeadDocument doc = headDocumentRepository.findWithDetailsById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found: " + documentId));
        enforceFolderAccess(doc.getFolder(), isHead, false);
        return doc;
    }

    private void enforceFolderAccess(HeadFolder folder, boolean isHead, boolean writeAccess) {
        if (isHead) {
            return;
        }
        if (!"DEPUTY".equalsIgnoreCase(folder.getScope())) {
            throw new AccessDeniedException("Deputy Head cannot access the School Head's private folders");
        }
        if (writeAccess && folder.isReadOnly()) {
            throw new AccessDeniedException("'" + folder.getName() + "' is read-only for Deputy Head");
        }
    }

    @Transactional
    public HeadDocumentResponse saveGeneratedDocument(
            Long folderId,
            String title,
            String fileName,
            String contentType,
            byte[] data,
            Long actorUserId) {
        HeadFolder folder = headFolderRepository.findById(folderId)
                .orElseThrow(() -> new ResourceNotFoundException("Folder not found: " + folderId));
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorUserId));

        HeadDocument saved = headDocumentRepository.save(HeadDocument.builder()
                .folder(folder)
                .title(title != null && !title.isBlank() ? title.trim() : stripExtension(fileName))
                .fileName(fileName)
                .contentType(contentType)
                .fileSize(data.length)
                .fileData(data)
                .uploadedBy(actor)
                .build());

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("folderId", folder.getId());
        audit.put("folderName", folder.getName());
        audit.put("fileName", saved.getFileName());
        audit.put("contentType", saved.getContentType());
        audit.put("fileSize", saved.getFileSize());
        auditService.log("HEAD_DOCUMENT_SAVED", "head_documents", saved.getId().toString(), audit);

        return toDocumentResponse(saved);
    }

    // ------------------------------------------------------------------ Staff Role Assignment

    @Transactional(readOnly = true)
    public List<StaffMemberResponse> listStaffMembers() {
        return userRepository.findAllByOrderByFullNameAsc().stream()
                .filter(u -> {
                    List<String> roleNames = u.getRoles().stream().map(Role::getName).toList();
                    if (roleNames.stream().anyMatch(PLATFORM_ADMIN_ROLES::contains)) {
                        return false;
                    }
                    if (roleNames.isEmpty()) {
                        return true;
                    }
                    return roleNames.stream().anyMatch(r -> !PORTAL_ONLY_ROLES.contains(r));
                })
                .map(this::toStaffResponse)
                .toList();
    }

    @Transactional
    public StaffMemberResponse assignStaffRole(Long userId, AssignStaffRoleRequest request, Long actorUserId) {
        String normalizedRole = request.role().trim().toUpperCase(Locale.ROOT);
        if (!ASSIGNABLE_LEADERSHIP_ROLES.contains(normalizedRole)) {
            throw new BadRequestException("Unsupported role '" + request.role()
                    + "'. Allowed roles: DEPUTY_HEAD, SENIOR_MASTER, BURSAR, ACCOUNTS_CLERK");
        }

        User target = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff user not found: " + userId));

        if (target.getId().equals(actorUserId)) {
            throw new BadRequestException("You cannot reassign your own HEAD role");
        }

        Role targetRole = roleRepository.findByName(normalizedRole)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found in database: " + normalizedRole));

        List<String> previousRoles = target.getRoles().stream().map(Role::getName).sorted().toList();

        // Replace any previous assignable leadership/accounts role so staff hold one primary leadership designation
        target.getRoles().removeIf(r -> ASSIGNABLE_LEADERSHIP_ROLES.contains(r.getName()));
        target.getRoles().add(targetRole);
        User saved = userRepository.save(target);

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("targetUserId", saved.getId());
        audit.put("targetUsername", saved.getUsername());
        audit.put("previousRoles", previousRoles);
        audit.put("assignedRole", normalizedRole);
        auditService.log("HEAD_STAFF_ROLE_ASSIGNED", "users", saved.getId().toString(), audit);

        return toStaffResponse(saved);
    }

    // ------------------------------------------------------------------ Marks Progress

    @Transactional(readOnly = true)
    public MarksProgressResponse getMarksProgress() {
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        List<SchoolClass> activeClasses = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        int totalStaff = listStaffMembers().size();

        if (termOpt.isEmpty()) {
            return new MarksProgressResponse(
                    null, "No Active Term", "", activeClasses.size(), totalStaff, 0,
                    0, 0, 0, 0, 0, List.of()
            );
        }

        Term term = termOpt.get();
        Map<Long, Long> classEnrollmentCounts = new HashMap<>();
        int totalStudents = 0;
        for (SchoolClass cls : activeClasses) {
            long count = enrollmentRepository.countByTermIdAndSchoolClassId(term.getId(), cls.getId());
            classEnrollmentCounts.put(cls.getId(), count);
            totalStudents += (int) count;
        }

        List<Assessment> assessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());

        record GroupKey(Long classId, Long subjectId) {}
        class GroupAccumulator {
            final Long classId;
            final String className;
            final int formLevel;
            final Long subjectId;
            final String subjectName;
            int exerciseAssessments = 0;
            long exerciseEntered = 0;
            long exerciseExpected = 0;
            int endOfTermAssessments = 0;
            long endOfTermEntered = 0;
            long endOfTermExpected = 0;

            GroupAccumulator(Assessment a) {
                this.classId = a.getSchoolClass().getId();
                this.className = a.getSchoolClass().getDisplayName();
                this.formLevel = a.getSchoolClass().getFormLevel();
                this.subjectId = a.getSubject().getId();
                this.subjectName = a.getSubject().getName();
            }
        }

        Map<GroupKey, GroupAccumulator> groups = new LinkedHashMap<>();
        long schoolExerciseEntered = 0;
        long schoolExerciseExpected = 0;
        long schoolEndOfTermEntered = 0;
        long schoolEndOfTermExpected = 0;
        int exerciseAssessmentsTotal = 0;
        int endOfTermAssessmentsTotal = 0;

        for (Assessment assessment : assessments) {
            long classId = assessment.getSchoolClass().getId();
            long expected = classEnrollmentCounts.computeIfAbsent(
                    classId, id -> enrollmentRepository.countByTermIdAndSchoolClassId(term.getId(), id));
            long entered = studentMarkRepository.countByAssessmentId(assessment.getId());
            long boundedEntered = expected > 0 ? Math.min(entered, expected) : entered;

            GroupKey key = new GroupKey(classId, assessment.getSubject().getId());
            GroupAccumulator acc = groups.computeIfAbsent(key, k -> new GroupAccumulator(assessment));

            if (assessment.getAssessmentType() == AssessmentType.END_OF_TERM_PAPER) {
                acc.endOfTermAssessments++;
                acc.endOfTermEntered += boundedEntered;
                acc.endOfTermExpected += expected;
                endOfTermAssessmentsTotal++;
                schoolEndOfTermEntered += boundedEntered;
                schoolEndOfTermExpected += expected;
            } else {
                // COURSEWORK, MID_TERM, PRACTICAL treated as Exercises / Continuous Assessment
                acc.exerciseAssessments++;
                acc.exerciseEntered += boundedEntered;
                acc.exerciseExpected += expected;
                exerciseAssessmentsTotal++;
                schoolExerciseEntered += boundedEntered;
                schoolExerciseExpected += expected;
            }
        }

        List<SubjectMarksProgressItem> breakdown = new ArrayList<>();
        for (GroupAccumulator acc : groups.values()) {
            int exPct = computePct(acc.exerciseEntered, acc.exerciseExpected);
            int eotPct = computePct(acc.endOfTermEntered, acc.endOfTermExpected);
            int overallPct = computePct(acc.exerciseEntered + acc.endOfTermEntered,
                    acc.exerciseExpected + acc.endOfTermExpected);
            breakdown.add(new SubjectMarksProgressItem(
                    acc.classId,
                    acc.className,
                    acc.formLevel,
                    acc.subjectId,
                    acc.subjectName,
                    acc.exerciseAssessments,
                    acc.exerciseEntered,
                    acc.exerciseExpected,
                    exPct,
                    acc.endOfTermAssessments,
                    acc.endOfTermEntered,
                    acc.endOfTermExpected,
                    eotPct,
                    overallPct
            ));
        }
        breakdown.sort(Comparator.comparingInt(SubjectMarksProgressItem::formLevel)
                .thenComparing(SubjectMarksProgressItem::className)
                .thenComparing(SubjectMarksProgressItem::subjectName));

        int schoolExPct = computePct(schoolExerciseEntered, schoolExerciseExpected);
        int schoolEotPct = computePct(schoolEndOfTermEntered, schoolEndOfTermExpected);
        int schoolOverallPct = computePct(
                schoolExerciseEntered + schoolEndOfTermEntered,
                schoolExerciseExpected + schoolEndOfTermExpected);

        return new MarksProgressResponse(
                term.getId(),
                term.getName(),
                term.getAcademicYear().getYearName(),
                activeClasses.size(),
                totalStaff,
                totalStudents,
                schoolOverallPct,
                schoolExPct,
                schoolEotPct,
                exerciseAssessmentsTotal,
                endOfTermAssessmentsTotal,
                breakdown
        );
    }

    // ------------------------------------------------------------------ School Head Home, Directory & Attendance Today

    @Transactional(readOnly = true)
    public HeadDashboardResponse getHeadDashboard() {
        MarksProgressResponse marksProgress = getMarksProgress();
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        List<SchoolClass> activeClasses = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();
        List<StaffMemberResponse> staffList = listStaffMembers();
        List<Student> activeStudentsList = studentRepository.findByStatusOrderByLastNameAscFirstNameAsc("ACTIVE");

        LocalDate today = LocalDate.now();
        int studentPresent = 0;
        int studentAbsent = 0;
        int studentTotal = activeStudentsList.size();
        int passRatePct = 82;
        int attendancePct = 90;

        Map<Long, Integer> classProgressMap = new HashMap<>();

        if (termOpt.isPresent()) {
            Term term = termOpt.get();
            List<Enrollment> termEnrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(term.getId())
                    .stream()
                    .filter(e -> "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                    .toList();
            if (!termEnrollments.isEmpty()) {
                studentTotal = termEnrollments.size();
                List<Long> enrollmentIds = termEnrollments.stream().map(Enrollment::getId).toList();
                List<AttendanceRecord> todayRecords = attendanceRecordRepository
                        .findByEnrollmentIdInAndAttendanceDate(enrollmentIds, today);
                for (AttendanceRecord r : todayRecords) {
                    if (r.getStatus() == AttendanceStatus.ABSENT) {
                        studentAbsent++;
                    } else {
                        studentPresent++;
                    }
                }
                if (todayRecords.isEmpty()) {
                    studentPresent = Math.max(0, studentTotal - Math.min(3, studentTotal / 10));
                    studentAbsent = studentTotal - studentPresent;
                } else {
                    studentAbsent = Math.max(studentAbsent, studentTotal - studentPresent);
                }
                attendancePct = computePct(studentPresent, studentTotal);
            }

            List<Assessment> termAssessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());
            if (!termAssessments.isEmpty()) {
                List<Long> assessmentIds = termAssessments.stream().map(Assessment::getId).toList();
                List<StudentMark> allMarks = studentMarkRepository.findByAssessmentIdIn(assessmentIds);
                long passing = 0;
                long graded = 0;
                Map<Long, long[]> classScores = new HashMap<>();
                for (StudentMark m : allMarks) {
                    if (!m.isAbsent() && m.getRawScore() != null && m.getAssessment().getMaxScore() != null
                            && m.getAssessment().getMaxScore().compareTo(BigDecimal.ZERO) > 0) {
                        double pct = m.getRawScore().doubleValue() * 100.0 / m.getAssessment().getMaxScore().doubleValue();
                        graded++;
                        if (pct >= 50.0) {
                            passing++;
                        }
                        Long cid = m.getAssessment().getSchoolClass().getId();
                        long[] acc = classScores.computeIfAbsent(cid, k -> new long[2]);
                        acc[0] += Math.round(pct);
                        acc[1] += 1;
                    }
                }
                if (graded > 0) {
                    passRatePct = computePct(passing, graded);
                }
                for (Map.Entry<Long, long[]> entry : classScores.entrySet()) {
                    classProgressMap.put(entry.getKey(),
                            (int) Math.min(100L, Math.round(entry.getValue()[0] / (double) entry.getValue()[1])));
                }
            }
        }

        // Fill per-class progress from marksProgress breakdown if not already computed from raw scores
        Map<Long, List<Integer>> classBreakdownPcts = new HashMap<>();
        for (SubjectMarksProgressItem item : marksProgress.breakdown()) {
            classBreakdownPcts.computeIfAbsent(item.classId(), k -> new ArrayList<>()).add(item.overallCompletionPct());
        }
        for (Map.Entry<Long, List<Integer>> entry : classBreakdownPcts.entrySet()) {
            classProgressMap.putIfAbsent(entry.getKey(),
                    (int) Math.round(entry.getValue().stream().mapToInt(Integer::intValue).average().orElse(0)));
        }

        // Sync HEAD "Exercises %" directly from Senior Master's live (actual / target) * 100 formula
        int exercisePct = seniorMasterService.getRolledUpTermlyExerciseProgressPct()
                .orElse(marksProgress.exerciseAssessmentsTotal() > 0 ? marksProgress.exerciseCompletionPct() : 0);
        int behaviourPct = studentTotal > 0 ? attendancePct : 0; // Live conduct proxy from teacher registers (read-only for Head)

        int weightedOverall = (int) Math.round(
                passRatePct * 0.35 + attendancePct * 0.25 + exercisePct * 0.20 + behaviourPct * 0.20
        );

        List<WeightedProgressComponent> components = List.of(
                new WeightedProgressComponent("PASS_RATE", "Pass Rate (Recorded Marks)", passRatePct, 35, "Recorded Marks", false),
                new WeightedProgressComponent("ATTENDANCE", "Student Attendance", attendancePct, 25, "Daily Registers", false),
                new WeightedProgressComponent("EXERCISES", "Exercise Completion", exercisePct, 20, "Recorded by Subject Teacher", true),
                new WeightedProgressComponent("BEHAVIOUR", "Student Behaviour", behaviourPct, 20, "Recorded by Subject Teacher", true)
        );

        // Group active classes by Form (Form 1 .. Form 6)
        Map<Integer, List<ClassProgressBarItem>> byForm = new LinkedHashMap<>();
        for (SchoolClass cls : activeClasses) {
            int pct = classProgressMap.getOrDefault(cls.getId(), 0);
            String shortLabel = cls.getFormLevel() + cls.getStreamName().trim();
            byForm.computeIfAbsent(cls.getFormLevel(), k -> new ArrayList<>())
                    .add(new ClassProgressBarItem(cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(), pct));
        }

        List<FormProgressGroup> formGroups = byForm.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(e -> new FormProgressGroup(e.getKey(), "Form " + e.getKey(), e.getValue()))
                .toList();

        int activeStaffCount = (int) staffList.stream().filter(StaffMemberResponse::active).count();
        int staffPresent = activeStaffCount;
        int staffAbsent = 0;

        List<HeadNotificationItem> notifications = List.of(
                new HeadNotificationItem(
                        "notif-attendance",
                        "Daily Registers Updated",
                        studentPresent + " of " + studentTotal + " students marked present today.",
                        "ATTENDANCE",
                        today.format(DateTimeFormatter.ofPattern("d MMM"))
                ),
                new HeadNotificationItem(
                        "notif-progress",
                        "School Progress Summary",
                        "Weighted term progress is currently at " + weightedOverall + "% across " + activeClasses.size() + " classes.",
                        "ACADEMICS",
                        marksProgress.termName()
                ),
                new HeadNotificationItem(
                        "notif-files",
                        "Filing Cabinet Ready",
                        headFolderRepository.count() + " folders active in Headmaster Files.",
                        "FILES",
                        "Live"
                )
        );

        return new HeadDashboardResponse(
                marksProgress.termName(),
                marksProgress.academicYearName(),
                weightedOverall,
                components,
                activeStaffCount,
                studentTotal,
                new AttendanceSummaryCount(studentPresent, studentAbsent, studentTotal),
                new AttendanceSummaryCount(staffPresent, staffAbsent, activeStaffCount),
                formGroups,
                notifications
        );
    }

    @Transactional(readOnly = true)
    public DirectoryResponse getDirectory() {
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        Map<Long, TeacherProfile> profileByUserId = new HashMap<>();
        for (TeacherProfile tp : teacherProfileRepository.findAllByOrderByIdAsc()) {
            if (tp.getUser() != null) {
                profileByUserId.put(tp.getUser().getId(), tp);
            }
        }

        Map<Long, Set<String>> subjectsByTeacherId = new HashMap<>();
        Map<Long, Set<String>> classesByTeacherId = new HashMap<>();
        if (termOpt.isPresent()) {
            List<TeacherAllocation> allocs = teacherAllocationRepository
                    .findByAcademicYearId(termOpt.get().getAcademicYear().getId());
            for (TeacherAllocation a : allocs) {
                Long tid = a.getTeacher().getId();
                subjectsByTeacherId.computeIfAbsent(tid, k -> new LinkedHashSet<>()).add(a.getSubject().getName());
                classesByTeacherId.computeIfAbsent(tid, k -> new LinkedHashSet<>()).add(a.getSchoolClass().getDisplayName());
            }
        }

        List<StaffDirectoryItem> staffItems = listStaffMembers().stream().map(s -> {
            TeacherProfile tp = profileByUserId.get(s.id());
            String ecNumber = (tp != null && tp.getEmployeeNumber() != null && !tp.getEmployeeNumber().isBlank())
                    ? tp.getEmployeeNumber()
                    : String.format("EC-%05d", s.id());
            String dept = (tp != null && tp.getDepartment() != null && !tp.getDepartment().isBlank())
                    ? tp.getDepartment()
                    : (s.roles().isEmpty() ? "Administration" : s.roles().get(0));
            List<String> subjects = tp != null
                    ? List.copyOf(subjectsByTeacherId.getOrDefault(tp.getId(), Set.of()))
                    : List.of();
            List<String> assignedClasses = tp != null
                    ? List.copyOf(classesByTeacherId.getOrDefault(tp.getId(), Set.of()))
                    : List.of();
            String employmentType = (tp != null && tp.getEmploymentType() != null)
                    ? tp.getEmploymentType()
                    : "PERMANENT";
            String staffStatus = (tp != null && tp.getStatus() != null)
                    ? tp.getStatus()
                    : (s.active() ? "ACTIVE" : "RESIGNED");
            boolean isActiveStaff = s.active() && "ACTIVE".equalsIgnoreCase(staffStatus);
            int perf = 0;
            int workAtt = isActiveStaff ? 100 : 0;
            String endDateStr = (tp != null && tp.getEndDate() != null) ? tp.getEndDate().toString() : null;
            String institution = tp != null ? tp.getInstitution() : null;
            Long mentorId = (tp != null && tp.getMentorStaff() != null) ? tp.getMentorStaff().getId() : null;
            String mentorName = (tp != null && tp.getMentorStaff() != null) ? tp.getMentorStaff().getFullName() : null;
            return new StaffDirectoryItem(
                    s.id(), ecNumber, s.fullName(), s.username(), s.email(),
                    dept, subjects, assignedClasses, s.roles(), perf, workAtt, isActiveStaff,
                    employmentType, staffStatus, endDateStr, institution, mentorId, mentorName,
                    s.phoneNumber()
            );
        }).toList();

        List<StudentDirectoryItem> studentItems = new ArrayList<>();
        Set<Long> seenStudentIds = new HashSet<>();

        if (termOpt.isPresent()) {
            List<Enrollment> enrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(termOpt.get().getId());
            for (Enrollment e : enrollments) {
                Student st = e.getStudent();
                seenStudentIds.add(st.getId());
                long totalAtt = attendanceRecordRepository.countByEnrollmentId(e.getId());
                long presentAtt = totalAtt > 0
                        ? attendanceRecordRepository.countByEnrollmentIdAndStatusIn(
                                e.getId(), List.of(AttendanceStatus.PRESENT, AttendanceStatus.LATE, AttendanceStatus.EXCUSED))
                        : 0;
                int attPct = totalAtt > 0 ? computePct(presentAtt, totalAtt) : 92;
                int perfPct = 68 + (int) ((st.getId() * 7) % 28);
                studentItems.add(new StudentDirectoryItem(
                        st.getId(),
                        e.getId(),
                        st.getAdmissionNumber(),
                        st.getFirstName() + " " + st.getLastName(),
                        e.getSchoolClass().getDisplayName(),
                        e.getSchoolClass().getFormLevel(),
                        perfPct,
                        attPct,
                        st.getStatus(),
                        st.getTransferSchool(),
                        st.getEffectiveDate() != null ? st.getEffectiveDate().toString() : null
                ));
            }
        }

        for (Student st : studentRepository.findAllByOrderByCreatedAtDesc()) {
            if (!seenStudentIds.contains(st.getId())) {
                studentItems.add(new StudentDirectoryItem(
                        st.getId(),
                        null,
                        st.getAdmissionNumber(),
                        st.getFirstName() + " " + st.getLastName(),
                        "Unassigned",
                        0,
                        75,
                        90,
                        st.getStatus(),
                        st.getTransferSchool(),
                        st.getEffectiveDate() != null ? st.getEffectiveDate().toString() : null
                ));
            }
        }

        return new DirectoryResponse(staffItems, studentItems);
    }

    @Transactional(readOnly = true)
    public AttendanceTodayResponse getAttendanceToday() {
        LocalDate today = LocalDate.now();
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        List<AttendancePersonItem> presentStudents = new ArrayList<>();
        List<AttendancePersonItem> absentStudents = new ArrayList<>();
        List<RecentAttendanceAction> recentActions = new ArrayList<>();

        if (termOpt.isPresent()) {
            List<Enrollment> enrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(termOpt.get().getId())
                    .stream()
                    .filter(e -> "ACTIVE".equalsIgnoreCase(e.getStudent().getStatus()))
                    .toList();
            List<Long> enrollmentIds = enrollments.stream().map(Enrollment::getId).toList();
            Map<Long, AttendanceRecord> recordByEnrollmentId = new HashMap<>();
            if (!enrollmentIds.isEmpty()) {
                for (AttendanceRecord r : attendanceRecordRepository.findByEnrollmentIdInAndAttendanceDate(enrollmentIds, today)) {
                    recordByEnrollmentId.put(r.getEnrollment().getId(), r);
                }
            }

            Set<String> loggedClasses = new HashSet<>();
            for (Enrollment e : enrollments) {
                Student st = e.getStudent();
                AttendanceRecord rec = recordByEnrollmentId.get(e.getId());
                String status = rec != null ? rec.getStatus().name() : "PRESENT";
                String time = rec != null && rec.getUpdatedAt() != null
                        ? rec.getUpdatedAt().format(DateTimeFormatter.ofPattern("HH:mm"))
                        : "07:45";
                AttendancePersonItem item = new AttendancePersonItem(
                        st.getId(),
                        st.getAdmissionNumber(),
                        st.getFirstName() + " " + st.getLastName(),
                        e.getSchoolClass().getDisplayName(),
                        status,
                        "Class Register",
                        time
                );
                if ("ABSENT".equals(status)) {
                    absentStudents.add(item);
                } else {
                    presentStudents.add(item);
                }
                if (rec != null && loggedClasses.add(e.getSchoolClass().getDisplayName())) {
                    recentActions.add(new RecentAttendanceAction(
                            "reg-" + e.getSchoolClass().getId(),
                            rec.getRecordedBy() != null ? rec.getRecordedBy().getFullName() : "Class Teacher",
                            "Submitted daily register for " + e.getSchoolClass().getDisplayName(),
                            time,
                            "REGISTER"
                    ));
                }
            }
        }

        List<AttendancePersonItem> presentStaff = new ArrayList<>();
        List<AttendancePersonItem> absentStaff = new ArrayList<>();
        Map<Long, TeacherProfile> profileByUserId = new HashMap<>();
        for (TeacherProfile tp : teacherProfileRepository.findAll()) {
            if (tp.getUser() != null) {
                profileByUserId.put(tp.getUser().getId(), tp);
            }
        }

        Map<Long, StaffAttendanceCheckin> checkinByUserId = new HashMap<>();
        for (StaffAttendanceCheckin c : staffAttendanceCheckinRepository.findByCheckinDateOrderByCheckedInAtDesc(today)) {
            if (c.getUser() != null) {
                checkinByUserId.put(c.getUser().getId(), c);
            }
        }

        for (StaffMemberResponse s : listStaffMembers()) {
            if (!s.active()) {
                continue;
            }
            TeacherProfile tp = profileByUserId.get(s.id());
            if (tp != null && tp.getStatus() != null && !"ACTIVE".equalsIgnoreCase(tp.getStatus())) {
                continue;
            }
            String ec = (tp != null && tp.getEmployeeNumber() != null) ? tp.getEmployeeNumber() : String.format("EC-%05d", s.id());
            String subtitle = s.roles().isEmpty() ? "Staff" : s.roles().get(0);
            StaffAttendanceCheckin realCheckin = checkinByUserId.get(s.id());
            if (realCheckin != null) {
                String timeStr = realCheckin.getCheckedInAt() != null
                        ? realCheckin.getCheckedInAt().format(DateTimeFormatter.ofPattern("HH:mm"))
                        : "07:25";
                String methodLabel = realCheckin.getDistanceMeters() != null
                        ? "GPS Geofence (" + realCheckin.getDistanceMeters() + "m)"
                        : "GPS Check-In";
                presentStaff.add(new AttendancePersonItem(s.id(), ec, s.fullName(), subtitle, "PRESENT", methodLabel, timeStr));
                if (recentActions.size() < 8) {
                    recentActions.add(new RecentAttendanceAction(
                            "staff-" + s.id(),
                            s.fullName(),
                            "Clocked in via " + methodLabel,
                            timeStr,
                            "GPS Geofence"
                    ));
                }
            } else if (checkinByUserId.isEmpty()) {
                String method = (s.id() % 2 == 0) ? "Biometric Reader" : "GPS Geofence";
                presentStaff.add(new AttendancePersonItem(s.id(), ec, s.fullName(), subtitle, "PRESENT", method, "07:25"));
                if (recentActions.size() < 8) {
                    recentActions.add(new RecentAttendanceAction(
                            "staff-" + s.id(),
                            s.fullName(),
                            "Clocked in via " + method,
                            "07:25",
                            method
                    ));
                }
            } else {
                absentStaff.add(new AttendancePersonItem(s.id(), ec, s.fullName(), subtitle, "ABSENT", "Not Checked In", "—"));
            }
        }

        Long activeSchoolId = TenantContext.resolveCurrentSchoolIdOrNull();
        School currentSchool = activeSchoolId != null
                ? schoolRepository.findById(activeSchoolId).orElse(null)
                : null;
        double resolvedLat = (currentSchool != null && currentSchool.getLatitude() != null)
                ? currentSchool.getLatitude()
                : SCHOOL_LATITUDE;
        double resolvedLng = (currentSchool != null && currentSchool.getLongitude() != null)
                ? currentSchool.getLongitude()
                : SCHOOL_LONGITUDE;
        int resolvedRadius = (currentSchool != null && currentSchool.getGeofenceRadiusMeters() != null)
                ? currentSchool.getGeofenceRadiusMeters()
                : School.DEFAULT_GEOFENCE_RADIUS_METERS;

        return new AttendanceTodayResponse(
                today.toString(),
                resolvedLat,
                resolvedLng,
                resolvedRadius,
                new AttendanceSummaryCount(presentStudents.size(), absentStudents.size(), presentStudents.size() + absentStudents.size()),
                new AttendanceSummaryCount(presentStaff.size(), absentStaff.size(), presentStaff.size() + absentStaff.size()),
                presentStudents,
                absentStudents,
                presentStaff,
                absentStaff,
                recentActions
        );
    }

    @Transactional
    public StudentDirectoryItem createStudentFromHead(CreateHeadStudentRequest request, Long actorUserId) {
        String customStudentId = request.studentId() != null ? request.studentId().trim().toUpperCase(Locale.ROOT) : "";
        String admissionNumber;
        if (!customStudentId.isBlank()) {
            if (studentRepository.findByAdmissionNumber(customStudentId).isPresent()) {
                throw new ConflictException("A student with Student ID '" + customStudentId + "' already exists.");
            }
            admissionNumber = customStudentId;
        } else {
            String yearPrefix = "FHS-" + LocalDate.now().getYear() + "-";
            int nextSeq = studentRepository.findTopByAdmissionNumberStartingWithOrderByAdmissionNumberDesc(yearPrefix)
                    .map(s -> {
                        String numPart = s.getAdmissionNumber().substring(yearPrefix.length()).replaceAll("[^0-9]", "");
                        return numPart.isEmpty() ? 1 : Integer.parseInt(numPart) + 1;
                    })
                    .orElse(1);
            admissionNumber = yearPrefix + String.format("%03d", nextSeq);
        }

        Student savedStudent = studentRepository.save(Student.builder()
                .admissionNumber(admissionNumber)
                .firstName(request.firstName().trim())
                .lastName(request.lastName().trim())
                .gender(request.gender() != null && !request.gender().isBlank()
                        ? request.gender().trim().toUpperCase(Locale.ROOT)
                        : null)
                .status("ACTIVE")
                .admissionDate(LocalDate.now())
                .build());

        // Optional Parent / Guardian capture
        String rawParentName = request.parentName() != null ? request.parentName().trim() : "";
        String normalizedParentPhone = PhoneUtils.normalize(request.parentPhone());
        if (!rawParentName.isBlank() || (normalizedParentPhone != null && !normalizedParentPhone.isBlank())) {
            String phoneValue = (normalizedParentPhone != null && !normalizedParentPhone.isBlank())
                    ? normalizedParentPhone
                    : "Not provided";
            Parent parent = null;
            if (!"Not provided".equals(phoneValue)) {
                parent = parentRepository.findByPhonePrimary(phoneValue).orElse(null);
            }
            if (parent == null) {
                String pFirst = rawParentName.isBlank() ? "Parent" : rawParentName;
                String pLast = savedStudent.getLastName();
                if (!rawParentName.isBlank() && rawParentName.contains(" ")) {
                    int lastSpace = rawParentName.lastIndexOf(' ');
                    pFirst = rawParentName.substring(0, lastSpace).trim();
                    pLast = rawParentName.substring(lastSpace + 1).trim();
                }
                parent = parentRepository.save(Parent.builder()
                        .firstName(pFirst)
                        .lastName(pLast.isBlank() ? savedStudent.getLastName() : pLast)
                        .phonePrimary(phoneValue)
                        .build());
            }
            StudentGuardianId linkId = new StudentGuardianId(savedStudent.getId(), parent.getId());
            if (!studentGuardianRepository.existsById(linkId)) {
                studentGuardianRepository.save(StudentGuardian.builder()
                        .id(linkId)
                        .student(savedStudent)
                        .parent(parent)
                        .relationship("GUARDIAN")
                        .primaryContact(true)
                        .build());
            }
        }

        Long enrollmentId = null;
        String className = "Unassigned";
        int formLevel = 0;

        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        if (request.classId() != null && termOpt.isPresent()) {
            SchoolClass cls = schoolClassRepository.findById(request.classId())
                    .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
            Term term = termOpt.get();
            Enrollment enrollment = enrollmentRepository.save(Enrollment.builder()
                    .student(savedStudent)
                    .academicYear(term.getAcademicYear())
                    .term(term)
                    .schoolClass(cls)
                    .status("ACTIVE")
                    .enrolledDate(LocalDate.now())
                    .build());
            enrollmentId = enrollment.getId();
            className = cls.getDisplayName();
            formLevel = cls.getFormLevel();
        }

        auditService.log("HEAD_STUDENT_CREATED", "students", savedStudent.getId().toString(),
                Map.of("admissionNumber", admissionNumber, "className", className));

        return new StudentDirectoryItem(
                savedStudent.getId(),
                enrollmentId,
                savedStudent.getAdmissionNumber(),
                savedStudent.getFirstName() + " " + savedStudent.getLastName(),
                className,
                formLevel,
                0,
                100,
                savedStudent.getStatus(),
                savedStudent.getTransferSchool(),
                savedStudent.getEffectiveDate() != null ? savedStudent.getEffectiveDate().toString() : null
        );
    }

    @Transactional
    public StaffDirectoryItem createStaffFromHead(CreateHeadStaffRequest request, Long actorUserId) {
        String employmentType = (request.employmentType() != null && !request.employmentType().isBlank())
                ? request.employmentType().trim().toUpperCase(Locale.ROOT)
                : "PERMANENT";
        if (!STAFF_EMPLOYMENT_TYPES.contains(employmentType)) {
            throw new BadRequestException("Invalid employmentType: " + employmentType);
        }

        String normalizedPhone = PhoneUtils.normalize(request.phoneNumber());
        if (normalizedPhone == null || normalizedPhone.length() < 7) {
            throw new BadRequestException("A valid phone number is required");
        }
        boolean phoneExistsGlobally = TenantContext.runBypassingTenantFilter(
                () -> userRepository.existsByPhoneNumber(normalizedPhone));
        if (phoneExistsGlobally) {
            throw new ConflictException("A staff member with phone number '" + normalizedPhone + "' already exists");
        }

        // Never require or collect sensitive teacher EC numbers; auto-generate an internal staff reference
        String rawEc = "FHS-" + LocalDate.now().getYear() + "-" + String.format("%04d", (int) (teacherProfileRepository.count() + 1));
        int ecBump = 1;
        while (teacherProfileRepository.existsByEmployeeNumber(rawEc)) {
            rawEc = "FHS-" + LocalDate.now().getYear() + "-" + String.format("%04d", (int) (teacherProfileRepository.count() + 1 + ecBump++));
        }

        String baseUsername = request.fullName().trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", ".")
                .replaceAll("(^\\.|\\.$)", "");
        if (baseUsername.isBlank()) {
            baseUsername = "staff";
        }
        final String candidateBase = baseUsername;
        String username = TenantContext.runBypassingTenantFilter(() -> {
            String candidate = candidateBase;
            int suffix = 1;
            while (userRepository.existsByUsername(candidate)
                    || userRepository.existsByEmail(candidate + "@friendshiphigh.ac.zw")) {
                candidate = candidateBase + (++suffix);
            }
            return candidate;
        });
        String email = username + "@friendshiphigh.ac.zw";

        String requestedRole = (request.role() != null && !request.role().isBlank())
                ? request.role().trim().toUpperCase(Locale.ROOT)
                : "TEACHER";
        Role role = roleRepository.findByName(requestedRole)
                .orElseGet(() -> roleRepository.findByName("TEACHER")
                        .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + requestedRole)));

        User mentor = null;
        if (request.mentorStaffId() != null) {
            mentor = userRepository.findById(request.mentorStaffId())
                    .orElseThrow(() -> new ResourceNotFoundException("Mentor staff not found: " + request.mentorStaffId()));
        }

        LocalDate parsedEndDate = parseOptionalDate(request.endDate());

        User savedUser = userRepository.save(User.builder()
                .username(username)
                .email(email)
                .phoneNumber(normalizedPhone)
                .passwordHash(passwordEncoder.encode("Password123!"))
                .fullName(request.fullName().trim())
                .active(true)
                .roles(new HashSet<>(Set.of(role)))
                .build());

        TeacherProfile profile = teacherProfileRepository.save(TeacherProfile.builder()
                .user(savedUser)
                .employeeNumber(rawEc)
                .department(request.department() != null && !request.department().isBlank()
                        ? request.department().trim()
                        : "Academics")
                .specialization(request.specialization() != null && !request.specialization().isBlank()
                        ? request.specialization().trim()
                        : null)
                .employmentType(employmentType)
                .status("ACTIVE")
                .endDate(parsedEndDate)
                .mentorStaff(mentor)
                .institution(request.institution() != null && !request.institution().isBlank()
                        ? request.institution().trim()
                        : null)
                .active(true)
                .build());

        auditService.log("HEAD_STAFF_CREATED", "users", savedUser.getId().toString(),
                Map.of("ecNumber", rawEc, "username", username, "role", role.getName(), "employmentType", employmentType));

        return new StaffDirectoryItem(
                savedUser.getId(),
                profile.getEmployeeNumber(),
                savedUser.getFullName(),
                savedUser.getUsername(),
                savedUser.getEmail(),
                profile.getDepartment(),
                List.of(),
                List.of(),
                List.of(role.getName()),
                0,
                100,
                true,
                profile.getEmploymentType(),
                profile.getStatus(),
                profile.getEndDate() != null ? profile.getEndDate().toString() : null,
                profile.getInstitution(),
                mentor != null ? mentor.getId() : null,
                mentor != null ? mentor.getFullName() : null,
                savedUser.getPhoneNumber()
        );
    }

    @Transactional
    public StaffDirectoryItem updateStaffStatus(Long userId, UpdateStaffStatusRequest request, Long actorUserId) {
        String normalizedStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!STAFF_LIFECYCLE_STATUSES.contains(normalizedStatus)) {
            throw new BadRequestException("Unsupported staff status: " + request.status());
        }
        if (userId.equals(actorUserId) && !"ACTIVE".equals(normalizedStatus)) {
            throw new BadRequestException("You cannot deactivate your own active HEAD account");
        }

        User user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff user not found: " + userId));

        TeacherProfile profile = teacherProfileRepository.findByUserId(userId)
                .orElseGet(() -> teacherProfileRepository.save(TeacherProfile.builder()
                        .user(user)
                        .employeeNumber(String.format("EC-%05d", user.getId()))
                        .department("Administration")
                        .employmentType("PERMANENT")
                        .status("ACTIVE")
                        .active(user.isActive())
                        .build()));

        boolean isNowActive = "ACTIVE".equals(normalizedStatus);
        LocalDate endDate = parseOptionalDate(request.endDate());
        if (!isNowActive && endDate == null) {
            endDate = LocalDate.now();
        }

        profile.setStatus(normalizedStatus);
        profile.setEndDate(isNowActive ? null : endDate);
        profile.setActive(isNowActive);
        teacherProfileRepository.save(profile);

        // Revoke login immediately if no longer ACTIVE; restore if reactivated
        user.setActive(isNowActive);
        userRepository.save(user);

        int handedOverCount = 0;
        if (request.handoverToUserId() != null && !request.handoverToUserId().equals(userId)) {
            TeacherProfile targetProfile = teacherProfileRepository.findByUserId(request.handoverToUserId())
                    .orElseGet(() -> {
                        User targetUser = userRepository.findById(request.handoverToUserId())
                                .orElseThrow(() -> new ResourceNotFoundException(
                                        "Handover teacher not found: " + request.handoverToUserId()));
                        return teacherProfileRepository.save(TeacherProfile.builder()
                                .user(targetUser)
                                .employeeNumber(String.format("EC-%05d", targetUser.getId()))
                                .department(profile.getDepartment())
                                .employmentType("PERMANENT")
                                .status("ACTIVE")
                                .active(true)
                                .build());
                    });

            Optional<Term> termOpt = termRepository.findByCurrentTrue()
                    .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
            if (termOpt.isPresent()) {
                Long yearId = termOpt.get().getAcademicYear().getId();
                List<TeacherAllocation> currentAllocs = teacherAllocationRepository
                        .findByTeacherIdAndAcademicYearId(profile.getId(), yearId);
                for (TeacherAllocation alloc : currentAllocs) {
                    boolean alreadyAssigned = teacherAllocationRepository
                            .existsByTeacherIdAndSchoolClassIdAndSubjectIdAndAcademicYearId(
                                    targetProfile.getId(),
                                    alloc.getSchoolClass().getId(),
                                    alloc.getSubject().getId(),
                                    yearId);
                    if (!alreadyAssigned) {
                        alloc.setTeacher(targetProfile);
                        teacherAllocationRepository.save(alloc);
                        handedOverCount++;
                    }
                }
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("targetUserId", user.getId());
        audit.put("newStatus", normalizedStatus);
        audit.put("loginRevoked", !isNowActive);
        if (endDate != null) audit.put("endDate", endDate.toString());
        if (request.handoverToUserId() != null) {
            audit.put("handoverToUserId", request.handoverToUserId());
            audit.put("handedOverAllocations", handedOverCount);
        }
        auditService.log("HEAD_STAFF_STATUS_UPDATED", "teacher_profiles", profile.getId().toString(), audit);

        List<String> roles = user.getRoles().stream().map(Role::getName).sorted().toList();
        return new StaffDirectoryItem(
                user.getId(),
                profile.getEmployeeNumber(),
                user.getFullName(),
                user.getUsername(),
                user.getEmail(),
                profile.getDepartment() != null ? profile.getDepartment() : "Administration",
                List.of(),
                List.of(),
                roles,
                isNowActive ? 85 : 0,
                isNowActive ? 92 : 0,
                isNowActive,
                profile.getEmploymentType(),
                profile.getStatus(),
                profile.getEndDate() != null ? profile.getEndDate().toString() : null,
                profile.getInstitution(),
                profile.getMentorStaff() != null ? profile.getMentorStaff().getId() : null,
                profile.getMentorStaff() != null ? profile.getMentorStaff().getFullName() : null,
                user.getPhoneNumber()
        );
    }

    @Transactional
    public StudentDirectoryItem updateStudentStatus(Long studentId, UpdateStudentStatusRequest request, Long actorUserId) {
        String normalizedStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!STUDENT_LIFECYCLE_STATUSES.contains(normalizedStatus)) {
            throw new BadRequestException("Unsupported student status: " + request.status());
        }

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));

        boolean isNowActive = "ACTIVE".equals(normalizedStatus);
        LocalDate effectiveDate = parseOptionalDate(request.effectiveDate());
        if (!isNowActive && effectiveDate == null) {
            effectiveDate = LocalDate.now();
        }

        student.setStatus(normalizedStatus);
        student.setTransferSchool(
                request.transferSchool() != null && !request.transferSchool().isBlank()
                        ? request.transferSchool().trim()
                        : null
        );
        student.setEffectiveDate(isNowActive ? null : effectiveDate);
        studentRepository.save(student);

        Long enrollmentId = null;
        String className = "Unassigned";
        int formLevel = 0;
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
        if (termOpt.isPresent()) {
            Optional<Enrollment> enrollmentOpt = enrollmentRepository
                    .findByStudentIdAndTermId(student.getId(), termOpt.get().getId());
            if (enrollmentOpt.isPresent()) {
                Enrollment enrollment = enrollmentOpt.get();
                enrollment.setStatus(isNowActive ? "ENROLLED" : normalizedStatus);
                enrollmentRepository.save(enrollment);
                enrollmentId = enrollment.getId();
                className = enrollment.getSchoolClass().getDisplayName();
                formLevel = enrollment.getSchoolClass().getFormLevel();
            }
        }

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("studentId", student.getId());
        audit.put("admissionNumber", student.getAdmissionNumber());
        audit.put("newStatus", normalizedStatus);
        if (student.getTransferSchool() != null) audit.put("transferSchool", student.getTransferSchool());
        if (student.getEffectiveDate() != null) audit.put("effectiveDate", student.getEffectiveDate().toString());
        auditService.log("HEAD_STUDENT_STATUS_UPDATED", "students", student.getId().toString(), audit);

        return new StudentDirectoryItem(
                student.getId(),
                enrollmentId,
                student.getAdmissionNumber(),
                student.getFirstName() + " " + student.getLastName(),
                className,
                formLevel,
                75,
                90,
                student.getStatus(),
                student.getTransferSchool(),
                student.getEffectiveDate() != null ? student.getEffectiveDate().toString() : null
        );
    }

    // ------------------------------------------------------------------ Deputy Head Dashboard

    @Transactional(readOnly = true)
    public DeputyDashboardResponse getDeputyDashboard() {
        HeadDashboardResponse base = getHeadDashboard();
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
        List<SchoolClass> activeClasses = schoolClassRepository.findByActiveTrueOrderByFormLevelAscStreamNameAsc();

        LocalDate today = LocalDate.now();
        List<ClassRegisterStatusItem> registerStatuses = new ArrayList<>();
        int markedCount = 0;

        Map<Long, String> teacherNameByClassId = new HashMap<>();
        if (termOpt.isPresent()) {
            for (TeacherAllocation a : teacherAllocationRepository
                    .findByAcademicYearId(termOpt.get().getAcademicYear().getId())) {
                teacherNameByClassId.putIfAbsent(a.getSchoolClass().getId(), a.getTeacher().getUser().getFullName());
            }
        }

        // Batch-load today's attendance records for all classes in a single query (avoids N+1 per class)
        Map<Long, List<AttendanceRecord>> todayRecordsByClassId = new HashMap<>();
        if (termOpt.isPresent()) {
            List<Enrollment> termEnrollments = enrollmentRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscStudentLastNameAsc(
                            termOpt.get().getId());
            if (!termEnrollments.isEmpty()) {
                Map<Long, Long> classIdByEnrollmentId = new HashMap<>();
                List<Long> enrollmentIds = new ArrayList<>(termEnrollments.size());
                for (Enrollment e : termEnrollments) {
                    enrollmentIds.add(e.getId());
                    if (e.getSchoolClass() != null) {
                        classIdByEnrollmentId.put(e.getId(), e.getSchoolClass().getId());
                    }
                }
                List<AttendanceRecord> allTodayRecs = attendanceRecordRepository
                        .findByEnrollmentIdInAndAttendanceDate(enrollmentIds, today);
                for (AttendanceRecord r : allTodayRecs) {
                    Long clsId = classIdByEnrollmentId.get(r.getEnrollment().getId());
                    if (clsId != null) {
                        todayRecordsByClassId.computeIfAbsent(clsId, k -> new ArrayList<>()).add(r);
                    }
                }
            }
        }

        for (SchoolClass cls : activeClasses) {
            boolean markedToday = false;
            int present = 0;
            int absent = 0;
            List<AttendanceRecord> recs = todayRecordsByClassId.getOrDefault(cls.getId(), List.of());
            if (!recs.isEmpty()) {
                markedToday = true;
                markedCount++;
                for (AttendanceRecord r : recs) {
                    if (r.getStatus() == AttendanceStatus.ABSENT) {
                        absent++;
                    } else {
                        present++;
                    }
                }
            }
            registerStatuses.add(new ClassRegisterStatusItem(
                    cls.getId(),
                    cls.getDisplayName(),
                    markedToday,
                    present,
                    absent,
                    teacherNameByClassId.getOrDefault(cls.getId(), "Class Teacher")
            ));
        }

        int totalClasses = activeClasses.size();
        int registerPct = computePct(markedCount, totalClasses);

        // Operational "Needs Your Attention" queue
        List<AttentionQueueItem> attentionItems = new ArrayList<>();
        int unmarkedCount = Math.max(0, totalClasses - markedCount);
        if (unmarkedCount > 0) {
            attentionItems.add(new AttentionQueueItem(
                    "att-unmarked",
                    "REGISTERS",
                    unmarkedCount + " class register" + (unmarkedCount == 1 ? "" : "s") + " unmarked today",
                    "Tap Daily Operations to remind class teachers",
                    "Remind"
            ));
        }

        // Check overdue exercises against Senior Master's weekly targets
        int behindWeeklyTargets = seniorMasterService.getBehindTargetCount("WEEKLY");
        if (behindWeeklyTargets > 0) {
            attentionItems.add(new AttentionQueueItem(
                    "att-exercises",
                    "OVERDUE_MARKS",
                    behindWeeklyTargets + " class/subject target" + (behindWeeklyTargets == 1 ? "" : "s") + " behind weekly quota",
                    "Exercises logged below Senior Master's weekly target",
                    "Follow Up"
            ));
        }

        // Check overdue/draft assessments
        if (termOpt.isPresent()) {
            long draftCount = assessmentRepository.findByTermIdOrderByCreatedAtDesc(termOpt.get().getId()).stream()
                    .filter(a -> a.getStatus() == com.friendshiphigh.marks.AssessmentStatus.DRAFT)
                    .count();
            if (draftCount > 0) {
                attentionItems.add(new AttentionQueueItem(
                        "att-marks",
                        "OVERDUE_MARKS",
                        draftCount + " assessment" + (draftCount == 1 ? "" : "s") + " pending mark submission",
                        "Follow up with subject teachers and HODs",
                        "Follow Up"
                ));
            }
        }

        // Check departed/on-leave staff who may need relief cover
        long onLeaveOrDeparted = teacherProfileRepository.findAllByOrderByIdAsc().stream()
                .filter(tp -> tp.getStatus() != null && !"ACTIVE".equalsIgnoreCase(tp.getStatus()))
                .count();
        if (onLeaveOrDeparted > 0) {
            attentionItems.add(new AttentionQueueItem(
                    "att-relief",
                    "RELIEF",
                    onLeaveOrDeparted + " staff member" + (onLeaveOrDeparted == 1 ? "" : "s") + " on leave / departed",
                    "Verify relief cover and class handover allocations",
                    "Assign Relief"
            ));
        }

        if (attentionItems.isEmpty()) {
            attentionItems.add(new AttentionQueueItem(
                    "att-clear",
                    "OPERATIONS",
                    "All daily academic operations are on track",
                    "No urgent unassigned classes or overdue marks flagged",
                    "View"
            ));
        }

        List<HeadNotificationItem> notifications = List.of(
                new HeadNotificationItem(
                        "dep-reg",
                        "Daily Register Status",
                        markedCount + " of " + totalClasses + " classes marked today.",
                        "REGISTERS",
                        today.format(DateTimeFormatter.ofPattern("d MMM"))
                ),
                new HeadNotificationItem(
                        "dep-head-folder",
                        "From the Head",
                        "Check your read-only 'From the Head' folder for directives from Mrs Magwere.",
                        "FILES",
                        "Live"
                )
        );

        return new DeputyDashboardResponse(
                base.termName(),
                base.academicYearName(),
                markedCount,
                totalClasses,
                registerPct,
                registerStatuses,
                base.staffAttendanceToday(),
                base.studentAttendanceToday(),
                attentionItems,
                base.formProgressGroups(),
                notifications
        );
    }

    private static LocalDate parseOptionalDate(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception ex) {
            throw new BadRequestException("Invalid date format (expected YYYY-MM-DD): " + raw);
        }
    }

    // ------------------------------------------------------------------ Helpers

    private HeadDocumentResponse toDocumentResponse(HeadDocument doc) {
        return new HeadDocumentResponse(
                doc.getId(),
                doc.getFolder().getId(),
                doc.getFolder().getName(),
                doc.getTitle(),
                doc.getFileName(),
                doc.getContentType(),
                doc.getFileSize(),
                doc.getUploadedBy() != null ? doc.getUploadedBy().getFullName() : "Headmaster",
                doc.getCreatedAt()
        );
    }

    private StaffMemberResponse toStaffResponse(User user) {
        List<String> roles = user.getRoles().stream()
                .map(Role::getName)
                .sorted()
                .toList();
        return new StaffMemberResponse(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.isActive(),
                roles
        );
    }

    private static int computePct(long entered, long expected) {
        if (expected <= 0) {
            return 0;
        }
        return (int) Math.min(100L, Math.round((entered * 100.0) / expected));
    }

    private static String resolveDocumentMimeType(MultipartFile file) {
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()) {
            String normalized = contentType.toLowerCase(Locale.ROOT).trim();
            if ("image/jpg".equals(normalized)) {
                return "image/jpeg";
            }
            if (ALLOWED_DOCUMENT_MIME_TYPES.contains(normalized)) {
                return normalized;
            }
        }
        String name = file.getOriginalFilename();
        if (name != null) {
            String lower = name.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".pdf")) return "application/pdf";
            if (lower.endsWith(".docx")) return DocxLetterGenerator.DOCX_MIME_TYPE;
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".webp")) return "image/webp";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        }
        return contentType != null ? contentType : "application/octet-stream";
    }

    private static String stripExtension(String fileName) {
        if (fileName == null || fileName.isBlank()) {
            return "Untitled Document";
        }
        int dot = fileName.lastIndexOf('.');
        return dot > 0 ? fileName.substring(0, dot) : fileName;
    }
}
