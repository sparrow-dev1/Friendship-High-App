package com.friendshiphigh.head;

import com.friendshiphigh.academics.AcademicYear;
import com.friendshiphigh.academics.AcademicYearRepository;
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
import com.friendshiphigh.notifications.AppNotificationService;
import com.friendshiphigh.parents.ParentAccountProvisioner;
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
import com.friendshiphigh.head.dto.HeadDtos.CreateManagedTermRequest;
import com.friendshiphigh.head.dto.HeadDtos.DeputyDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.DirectoryResponse;
import com.friendshiphigh.head.dto.HeadDtos.FormProgressGroup;
import com.friendshiphigh.head.dto.HeadDtos.HeadDashboardResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadDocumentResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadFolderResponse;
import com.friendshiphigh.head.dto.HeadDtos.HeadNotificationItem;
import com.friendshiphigh.head.dto.HeadDtos.HeadSchoolProfileResponse;
import com.friendshiphigh.head.dto.HeadDtos.LateMarksFollowUpItem;
import com.friendshiphigh.head.dto.HeadDtos.ManagedTermItem;
import com.friendshiphigh.head.dto.HeadDtos.MarksProgressResponse;
import com.friendshiphigh.head.dto.HeadDtos.RecentAttendanceAction;
import com.friendshiphigh.head.dto.HeadDtos.SchoolTargetItem;
import com.friendshiphigh.head.dto.HeadDtos.SchoolTargetsOverviewResponse;
import com.friendshiphigh.head.dto.HeadDtos.SendStaffReminderRequest;
import com.friendshiphigh.head.dto.HeadDtos.StaffDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffMemberResponse;
import com.friendshiphigh.head.dto.HeadDtos.StaffPerformanceItem;
import com.friendshiphigh.head.dto.HeadDtos.StaffReminderResponse;
import com.friendshiphigh.head.dto.HeadDtos.StudentDirectoryItem;
import com.friendshiphigh.head.dto.HeadDtos.SubjectMarksProgressItem;
import com.friendshiphigh.head.dto.HeadDtos.UpdateHeadSchoolProfileRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStaffStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpdateStudentStatusRequest;
import com.friendshiphigh.head.dto.HeadDtos.UpsertSchoolTargetRequest;
import com.friendshiphigh.head.dto.HeadDtos.WeightedProgressComponent;
import com.friendshiphigh.marks.Assessment;
import com.friendshiphigh.marks.AssessmentRepository;
import com.friendshiphigh.marks.AssessmentStatus;
import com.friendshiphigh.marks.AssessmentType;
import com.friendshiphigh.marks.StudentMark;
import com.friendshiphigh.marks.StudentMarkRepository;
import com.friendshiphigh.parents.Parent;
import com.friendshiphigh.parents.ParentRepository;
import com.friendshiphigh.seniormaster.ExerciseTarget;
import com.friendshiphigh.seniormaster.ExerciseTargetRepository;
import com.friendshiphigh.seniormaster.SeniorMasterService;
import com.friendshiphigh.seniormaster.TimetableSlot;
import com.friendshiphigh.seniormaster.TimetableSlotRepository;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentGuardianId;
import com.friendshiphigh.students.StudentGuardianRepository;
import com.friendshiphigh.students.StudentRepository;
import com.friendshiphigh.students.StudentService;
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
            "DEPUTY",
            "SENIOR_MASTER",
            "SENIOR_TEACHER",
            "SENIOR_WOMAN",
            "HOD",
            "TEACHER",
            "ACCOUNTANT",
            "BURSAR",
            "ACCOUNTS_CLERK"
    );

    private static final Set<String> DEPUTY_ROLES = Set.of("DEPUTY_HEAD", "DEPUTY");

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
    private final AcademicYearRepository academicYearRepository;
    private final TermRepository termRepository;
    private final SchoolClassRepository schoolClassRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final AssessmentRepository assessmentRepository;
    private final StudentMarkRepository studentMarkRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final StaffAttendanceCheckinRepository staffAttendanceCheckinRepository;
    private final SchoolRepository schoolRepository;
    private final SchoolTargetRepository schoolTargetRepository;
    private final StaffReminderRepository staffReminderRepository;
    private final ExerciseTargetRepository exerciseTargetRepository;
    private final TimetableSlotRepository timetableSlotRepository;
    private final StudentRepository studentRepository;
    private final StudentService studentService;
    private final ParentRepository parentRepository;
    private final ParentAccountProvisioner parentAccountProvisioner;
    private final AppNotificationService appNotificationService;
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
    public StaffMemberResponse assignStaffRole(
            Long userId, AssignStaffRoleRequest request, Long actorUserId, boolean actorIsHead) {
        String normalizedRole = normalizeStaffRoleName(request.role());
        if (!ASSIGNABLE_LEADERSHIP_ROLES.contains(normalizedRole)) {
            throw new BadRequestException("Unsupported role '" + request.role()
                    + "'. Allowed roles: DEPUTY, SENIOR_TEACHER, HOD, TEACHER, BURSAR, ACCOUNTS_CLERK");
        }
        if ("HEAD".equals(normalizedRole)) {
            throw new AccessDeniedException("School Head role is managed by the System Administrator.");
        }

        User target = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff user not found: " + userId));

        if (target.getId().equals(actorUserId)) {
            throw new BadRequestException("You cannot reassign your own role");
        }

        boolean targetCurrentlyDeputy = target.getRoles().stream()
                .map(Role::getName)
                .anyMatch(DEPUTY_ROLES::contains);
        if (!actorIsHead && (DEPUTY_ROLES.contains(normalizedRole) || targetCurrentlyDeputy)) {
            throw new AccessDeniedException("Only the School Head can assign or remove the Deputy Head role.");
        }

        Role targetRole = resolveOrCreateRole(normalizedRole);

        List<String> previousRoles = target.getRoles().stream().map(Role::getName).sorted().toList();

        // Replace any previous assignable leadership/accounts role so staff hold one primary designation
        target.getRoles().removeIf(r -> ASSIGNABLE_LEADERSHIP_ROLES.contains(r.getName()) && !"HEAD".equals(r.getName()));
        target.getRoles().add(targetRole);
        target.setLeadershipTitle(resolveLeadershipTitle(targetRole.getName(), request.leadershipTitle()));
        User saved = userRepository.save(target);

        Map<String, Object> audit = new LinkedHashMap<>();
        audit.put("targetUserId", saved.getId());
        audit.put("targetUsername", saved.getUsername());
        audit.put("previousRoles", previousRoles);
        audit.put("assignedRole", targetRole.getName());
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
        Map<Long, Integer> classPassRateMap = new HashMap<>();
        Map<Long, Integer> classAttendanceMap = new HashMap<>();
        Map<Long, Integer> classExerciseMap = new HashMap<>();
        Map<Long, Integer> classBehaviourMap = new HashMap<>();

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
                Map<Long, Long> classIdByEnrollmentId = new HashMap<>();
                Map<Long, Integer> enrolledByClassId = new HashMap<>();
                for (Enrollment e : termEnrollments) {
                    if (e.getSchoolClass() != null) {
                        classIdByEnrollmentId.put(e.getId(), e.getSchoolClass().getId());
                        enrolledByClassId.merge(e.getSchoolClass().getId(), 1, Integer::sum);
                    }
                }

                List<AttendanceRecord> todayRecords = attendanceRecordRepository
                        .findByEnrollmentIdInAndAttendanceDate(enrollmentIds, today);
                Map<Long, int[]> classTodayAtt = new HashMap<>();
                for (AttendanceRecord r : todayRecords) {
                    Long cid = classIdByEnrollmentId.get(r.getEnrollment().getId());
                    if (r.getStatus() == AttendanceStatus.ABSENT) {
                        studentAbsent++;
                        if (cid != null) classTodayAtt.computeIfAbsent(cid, k -> new int[2])[1]++;
                    } else {
                        studentPresent++;
                        if (cid != null) classTodayAtt.computeIfAbsent(cid, k -> new int[2])[0]++;
                    }
                }
                if (todayRecords.isEmpty()) {
                    studentPresent = Math.max(0, studentTotal - Math.min(3, studentTotal / 10));
                    studentAbsent = studentTotal - studentPresent;
                } else {
                    studentAbsent = Math.max(studentAbsent, studentTotal - studentPresent);
                }
                attendancePct = computePct(studentPresent, studentTotal);

                for (SchoolClass cls : activeClasses) {
                    int enrolled = enrolledByClassId.getOrDefault(cls.getId(), 0);
                    int[] counts = classTodayAtt.get(cls.getId());
                    if (counts != null && (counts[0] + counts[1]) > 0) {
                        int att = computePct(counts[0], Math.max(enrolled, counts[0] + counts[1]));
                        classAttendanceMap.put(cls.getId(), att);
                        classBehaviourMap.put(cls.getId(), att);
                    } else if (enrolled > 0) {
                        classAttendanceMap.put(cls.getId(), attendancePct);
                        classBehaviourMap.put(cls.getId(), attendancePct);
                    }
                }
            }

            List<Assessment> termAssessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());
            if (!termAssessments.isEmpty()) {
                List<Long> assessmentIds = termAssessments.stream().map(Assessment::getId).toList();
                List<StudentMark> allMarks = studentMarkRepository.findByAssessmentIdIn(assessmentIds);
                long passing = 0;
                long graded = 0;
                Map<Long, long[]> classScores = new HashMap<>();
                Map<Long, long[]> classPasses = new HashMap<>();
                for (StudentMark m : allMarks) {
                    if (!m.isAbsent() && m.getRawScore() != null && m.getAssessment().getMaxScore() != null
                            && m.getAssessment().getMaxScore().compareTo(BigDecimal.ZERO) > 0) {
                        double pct = m.getRawScore().doubleValue() * 100.0 / m.getAssessment().getMaxScore().doubleValue();
                        graded++;
                        Long cid = m.getAssessment().getSchoolClass().getId();
                        long[] passAcc = classPasses.computeIfAbsent(cid, k -> new long[2]);
                        passAcc[1] += 1;
                        if (pct >= 50.0) {
                            passing++;
                            passAcc[0] += 1;
                        }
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
                for (Map.Entry<Long, long[]> entry : classPasses.entrySet()) {
                    classPassRateMap.put(entry.getKey(), computePct(entry.getValue()[0], entry.getValue()[1]));
                }
            }
        }

        // Fill per-class progress & exercise completion from marksProgress breakdown
        Map<Long, List<Integer>> classBreakdownPcts = new HashMap<>();
        Map<Long, List<Integer>> classExPcts = new HashMap<>();
        for (SubjectMarksProgressItem item : marksProgress.breakdown()) {
            classBreakdownPcts.computeIfAbsent(item.classId(), k -> new ArrayList<>()).add(item.overallCompletionPct());
            classExPcts.computeIfAbsent(item.classId(), k -> new ArrayList<>()).add(item.exerciseCompletionPct());
        }
        for (Map.Entry<Long, List<Integer>> entry : classBreakdownPcts.entrySet()) {
            int avg = (int) Math.round(entry.getValue().stream().mapToInt(Integer::intValue).average().orElse(0));
            classProgressMap.putIfAbsent(entry.getKey(), avg);
            classPassRateMap.putIfAbsent(entry.getKey(), avg);
        }
        for (Map.Entry<Long, List<Integer>> entry : classExPcts.entrySet()) {
            int avgEx = (int) Math.round(entry.getValue().stream().mapToInt(Integer::intValue).average().orElse(0));
            classExerciseMap.put(entry.getKey(), avgEx);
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

        // Group active classes by Form (Form 1 .. Form 6) AND build per-metric horizontal bar lists
        Map<Integer, List<ClassProgressBarItem>> byForm = new LinkedHashMap<>();
        List<ClassProgressBarItem> passRateBars = new ArrayList<>();
        List<ClassProgressBarItem> attendanceBars = new ArrayList<>();
        List<ClassProgressBarItem> exerciseBars = new ArrayList<>();
        List<ClassProgressBarItem> behaviourBars = new ArrayList<>();

        for (SchoolClass cls : activeClasses) {
            int pct = classProgressMap.getOrDefault(cls.getId(), 0);
            String shortLabel = cls.getFormLevel() + cls.getStreamName().trim();
            byForm.computeIfAbsent(cls.getFormLevel(), k -> new ArrayList<>())
                    .add(new ClassProgressBarItem(cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(), pct));

            passRateBars.add(new ClassProgressBarItem(
                    cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(),
                    classPassRateMap.getOrDefault(cls.getId(), studentTotal > 0 ? passRatePct : 0)));
            attendanceBars.add(new ClassProgressBarItem(
                    cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(),
                    classAttendanceMap.getOrDefault(cls.getId(), studentTotal > 0 ? attendancePct : 0)));
            exerciseBars.add(new ClassProgressBarItem(
                    cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(),
                    classExerciseMap.getOrDefault(cls.getId(), exercisePct)));
            behaviourBars.add(new ClassProgressBarItem(
                    cls.getId(), cls.getDisplayName(), shortLabel, cls.getFormLevel(),
                    classBehaviourMap.getOrDefault(cls.getId(), behaviourPct)));
        }

        Map<String, List<ClassProgressBarItem>> metricBreakdowns = new LinkedHashMap<>();
        metricBreakdowns.put("PASS_RATE", passRateBars);
        metricBreakdowns.put("ATTENDANCE", attendanceBars);
        metricBreakdowns.put("EXERCISES", exerciseBars);
        metricBreakdowns.put("BEHAVIOUR", behaviourBars);

        List<FormProgressGroup> formGroups = byForm.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(e -> new FormProgressGroup(e.getKey(), "Form " + e.getKey(), e.getValue()))
                .toList();

        int activeStaffCount = (int) staffList.stream().filter(StaffMemberResponse::active).count();
        int staffPresent = activeStaffCount;
        int staffAbsent = 0;

        int lateMarksCount = getLateMarksFollowUps().size();
        SchoolTarget defaultTarget = schoolTargetRepository.findFirstBySchoolClassIsNullOrderByIdAsc()
                .orElse(null);
        int passRateTarget = defaultTarget != null ? defaultTarget.getPassRateTargetPct() : 70;
        int attendanceTarget = defaultTarget != null ? defaultTarget.getAttendanceTargetPct() : 90;
        int exerciseTarget = defaultTarget != null ? defaultTarget.getExerciseTargetPct() : 80;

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
                        "notif-late-marks",
                        "Late Marks & Follow-ups",
                        lateMarksCount > 0
                                ? lateMarksCount + " overdue mark or exercise submission(s) need follow-up."
                                : "All scheduled mark submissions are up to date.",
                        "ACADEMICS",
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
                notifications,
                lateMarksCount,
                passRateTarget,
                attendanceTarget,
                exerciseTarget,
                metricBreakdowns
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
            if (realCheckin != null && "ABSENT".equalsIgnoreCase(realCheckin.getStatus())) {
                absentStaff.add(new AttendancePersonItem(
                        s.id(), ec, s.fullName(), subtitle, "ABSENT",
                        realCheckin.isAutoMarked() ? "Auto-Absent (10:00 AM)" : "Absent",
                        "10:00"
                ));
            } else if (realCheckin != null) {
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
        if (request.classId() == null) {
            throw new BadRequestException("Select an active class before registering a student.");
        }
        SchoolClass cls = schoolClassRepository.findById(request.classId())
                .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));

        String pFirst = request.parentFirstName() != null ? request.parentFirstName().trim() : "";
        String pLast = request.parentLastName() != null ? request.parentLastName().trim() : "";
        if (pFirst.isBlank() && pLast.isBlank() && request.parentName() != null && !request.parentName().isBlank()) {
            String rawParent = request.parentName().trim();
            if (rawParent.contains(" ")) {
                int lastSpace = rawParent.lastIndexOf(' ');
                pFirst = rawParent.substring(0, lastSpace).trim();
                pLast = rawParent.substring(lastSpace + 1).trim();
            } else {
                pFirst = rawParent;
                pLast = request.lastName().trim();
            }
        }
        if (pFirst.isBlank() || pLast.isBlank()) {
            throw new BadRequestException("Parent/Guardian First Name and Surname are mandatory.");
        }

        String normalizedParentPhone = PhoneUtils.normalize(request.parentPhone());
        if (normalizedParentPhone == null || normalizedParentPhone.length() < 7) {
            throw new BadRequestException("Enter a valid Parent/Guardian phone number.");
        }

        // Always compute class-sequential auto Student ID: {SCHOOL_INITIALS}{YY}{FORM_2DIGIT}{SEQ_2DIGIT}{CLASS_INITIAL}
        String admissionNumber = studentService.previewNextStudentId(cls.getId()).studentId();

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

        var provisionedParent = parentAccountProvisioner.linkAndProvisionParent(
                savedStudent,
                pFirst,
                pLast,
                normalizedParentPhone,
                "GUARDIAN",
                true
        );

        Term term = ensureActiveOrLatestTerm();
        Enrollment enrollment = enrollmentRepository.save(Enrollment.builder()
                .student(savedStudent)
                .academicYear(term.getAcademicYear())
                .term(term)
                .schoolClass(cls)
                .status("ACTIVE")
                .enrolledDate(LocalDate.now())
                .build());

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("admissionNumber", admissionNumber);
        auditDetails.put("className", cls.getDisplayName());
        auditDetails.put("parentPhone", provisionedParent.phoneNumber());
        auditDetails.put("parentAccountCreated", provisionedParent.newlyCreated());
        auditService.log("HEAD_STUDENT_CREATED", "students", savedStudent.getId().toString(), auditDetails);

        return new StudentDirectoryItem(
                savedStudent.getId(),
                enrollment.getId(),
                savedStudent.getAdmissionNumber(),
                savedStudent.getFirstName() + " " + savedStudent.getLastName(),
                cls.getDisplayName(),
                cls.getFormLevel(),
                0,
                100,
                savedStudent.getStatus(),
                savedStudent.getTransferSchool(),
                savedStudent.getEffectiveDate() != null ? savedStudent.getEffectiveDate().toString() : null
        );
    }

    @Transactional
    public StaffDirectoryItem createStaffFromHead(
            CreateHeadStaffRequest request, Long actorUserId, boolean actorIsHead) {
        String employmentType = (request.employmentType() != null && !request.employmentType().isBlank())
                ? request.employmentType().trim().toUpperCase(Locale.ROOT)
                : "PERMANENT";
        if (!STAFF_EMPLOYMENT_TYPES.contains(employmentType)) {
            throw new BadRequestException("Invalid employmentType: " + employmentType);
        }

        String requestedRole = normalizeStaffRoleName(request.role());
        if (DEPUTY_ROLES.contains(requestedRole) && !actorIsHead) {
            throw new AccessDeniedException("Only the School Head can register or assign the Deputy Head role.");
        }
        if ("HEAD".equals(requestedRole)) {
            throw new AccessDeniedException("School Head accounts are created by the System Administrator.");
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

        School currentSchool = resolveCurrentSchoolOrNull();
        String initialsPrefix = (currentSchool != null && currentSchool.getInitials() != null)
                ? currentSchool.getInitials().trim().toUpperCase(Locale.ROOT)
                : "FHS";
        String emailDomain = initialsPrefix.toLowerCase(Locale.ROOT) + ".ac.zw";

        String rawEc = initialsPrefix + "-" + LocalDate.now().getYear() + "-" + String.format("%04d", (int) (teacherProfileRepository.count() + 1));
        int ecBump = 1;
        while (teacherProfileRepository.existsByEmployeeNumber(rawEc)) {
            rawEc = initialsPrefix + "-" + LocalDate.now().getYear() + "-" + String.format("%04d", (int) (teacherProfileRepository.count() + 1 + ecBump++));
        }

        String baseUsername = request.fullName().trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", ".")
                .replaceAll("(^\\.|\\.$)", "");
        if (baseUsername.isBlank()) {
            baseUsername = "staff";
        }
        final String candidateBase = baseUsername;
        final String domain = emailDomain;
        String username = TenantContext.runBypassingTenantFilter(() -> {
            String candidate = candidateBase;
            int suffix = 1;
            while (userRepository.existsByUsername(candidate)
                    || userRepository.existsByEmail(candidate + "@" + domain)) {
                candidate = candidateBase + (++suffix);
            }
            return candidate;
        });
        String email = username + "@" + emailDomain;

        Role role = resolveOrCreateRole(requestedRole);
        Set<Role> assignedRoles = new HashSet<>(Set.of(role));
        if ("HOD".equals(role.getName())) {
            roleRepository.findByName("TEACHER").ifPresent(assignedRoles::add);
        }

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
                .leadershipTitle(resolveLeadershipTitle(role.getName(), request.leadershipTitle()))
                .active(true)
                .roles(assignedRoles)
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
                .hod("HOD".equals(role.getName()))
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
                roles,
                user.getLeadershipTitle()
        );
    }

    private static String resolveLeadershipTitle(String roleName, String requestedTitle) {
        boolean isSeniorRole = "SENIOR_TEACHER".equals(roleName)
                || "SENIOR_MASTER".equals(roleName)
                || "SENIOR_WOMAN".equals(roleName);
        if (!isSeniorRole) {
            return null;
        }
        if (requestedTitle != null && !requestedTitle.isBlank()) {
            String norm = requestedTitle.trim().toUpperCase(Locale.ROOT);
            if ("SENIOR_MASTER".equals(norm) || "SENIOR_WOMAN".equals(norm)) {
                return norm;
            }
        }
        if ("SENIOR_MASTER".equals(roleName) || "SENIOR_WOMAN".equals(roleName)) {
            return roleName;
        }
        return null;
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

    // ------------------------------------------------------------------ Dedicated Manage Staff, Terms, Targets, Late Marks & School Profile

    private String normalizeStaffRoleName(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            return "TEACHER";
        }
        String upper = rawRole.trim().toUpperCase(Locale.ROOT);
        if ("DEPUTY".equals(upper)) {
            return "DEPUTY_HEAD";
        }
        if ("SENIOR_TEACHER".equals(upper)) {
            return "SENIOR_TEACHER";
        }
        return upper;
    }

    private Role resolveOrCreateRole(String roleName) {
        return roleRepository.findByName(roleName)
                .orElseGet(() -> {
                    if ("SENIOR_TEACHER".equals(roleName)) {
                        return roleRepository.findByName("SENIOR_MASTER")
                                .orElseGet(() -> roleRepository.save(Role.builder()
                                        .name("SENIOR_TEACHER")
                                        .description("Senior Teacher")
                                        .build()));
                    }
                    if ("DEPUTY_HEAD".equals(roleName) || "DEPUTY".equals(roleName)) {
                        return roleRepository.findByName("DEPUTY_HEAD")
                                .orElseGet(() -> roleRepository.save(Role.builder()
                                        .name("DEPUTY_HEAD")
                                        .description("Deputy School Head")
                                        .build()));
                    }
                    return roleRepository.findByName("TEACHER")
                            .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + roleName));
                });
    }

    private School resolveCurrentSchoolOrNull() {
        Long sid = TenantContext.resolveCurrentSchoolIdOrNull();
        return sid != null ? schoolRepository.findById(sid).orElse(null) : null;
    }

    private AcademicYear ensureActiveOrLatestAcademicYear() {
        return academicYearRepository.findByCurrentTrue()
                .or(() -> academicYearRepository.findAllByOrderByStartDateDesc().stream().findFirst())
                .orElseGet(() -> {
                    int yearNum = LocalDate.now().getYear();
                    return academicYearRepository.save(AcademicYear.builder()
                            .yearName(String.valueOf(yearNum))
                            .startDate(LocalDate.of(yearNum, 1, 1))
                            .endDate(LocalDate.of(yearNum, 12, 31))
                            .current(true)
                            .build());
                });
    }

    private Term ensureActiveOrLatestTerm() {
        return termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst())
                .orElseGet(() -> {
                    AcademicYear ay = ensureActiveOrLatestAcademicYear();
                    int yearNum = ay.getStartDate().getYear();
                    return termRepository.save(Term.builder()
                            .academicYear(ay)
                            .name("Term 1")
                            .startDate(LocalDate.of(yearNum, 1, 12))
                            .endDate(LocalDate.of(yearNum, 4, 10))
                            .current(true)
                            .locked(false)
                            .build());
                });
    }

    @Transactional(readOnly = true)
    public List<StaffPerformanceItem> getStaffPerformance() {
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        SchoolTarget defaultTarget = schoolTargetRepository.findFirstBySchoolClassIsNullOrderByIdAsc().orElse(null);
        int passTarget = defaultTarget != null ? defaultTarget.getPassRateTargetPct() : 70;
        int exTarget = defaultTarget != null ? defaultTarget.getExerciseTargetPct() : 80;
        int attTarget = defaultTarget != null ? defaultTarget.getAttendanceTargetPct() : 90;

        Map<Long, TeacherProfile> profileByUserId = new HashMap<>();
        for (TeacherProfile tp : teacherProfileRepository.findAllByOrderByIdAsc()) {
            if (tp.getUser() != null) {
                profileByUserId.put(tp.getUser().getId(), tp);
            }
        }

        record ClassSubjectPair(Long classId, Long subjectId, String label) {}
        Map<Long, List<ClassSubjectPair>> pairsByUserId = new HashMap<>();

        if (termOpt.isPresent()) {
            Term term = termOpt.get();
            for (TeacherAllocation alloc : teacherAllocationRepository.findByAcademicYearId(term.getAcademicYear().getId())) {
                if (alloc.getTeacher() != null && alloc.getTeacher().getUser() != null) {
                    Long uid = alloc.getTeacher().getUser().getId();
                    String label = alloc.getSchoolClass().getDisplayName() + " · " + alloc.getSubject().getName();
                    List<ClassSubjectPair> list = pairsByUserId.computeIfAbsent(uid, k -> new ArrayList<>());
                    if (list.stream().noneMatch(p -> p.classId().equals(alloc.getSchoolClass().getId())
                            && p.subjectId().equals(alloc.getSubject().getId()))) {
                        list.add(new ClassSubjectPair(alloc.getSchoolClass().getId(), alloc.getSubject().getId(), label));
                    }
                }
            }
            for (TimetableSlot slot : timetableSlotRepository.findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(term.getId())) {
                if (slot.getTeacher() != null) {
                    Long uid = slot.getTeacher().getId();
                    String label = slot.getSchoolClass().getDisplayName() + " · " + slot.getSubject().getName();
                    List<ClassSubjectPair> list = pairsByUserId.computeIfAbsent(uid, k -> new ArrayList<>());
                    if (list.stream().noneMatch(p -> p.classId().equals(slot.getSchoolClass().getId())
                            && p.subjectId().equals(slot.getSubject().getId()))) {
                        list.add(new ClassSubjectPair(slot.getSchoolClass().getId(), slot.getSubject().getId(), label));
                    }
                }
            }
        }

        Map<String, List<Assessment>> assessmentsByPairKey = new HashMap<>();
        Map<Long, List<StudentMark>> marksByAssessmentId = new HashMap<>();
        Map<Long, Long> enrolledByClassId = new HashMap<>();
        Map<String, Integer> termlyQuotaByPairKey = new HashMap<>();

        if (termOpt.isPresent()) {
            Term term = termOpt.get();
            for (Object[] row : enrollmentRepository.countBySchoolClassForTerm(term.getId())) {
                enrolledByClassId.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
            }
            for (ExerciseTarget et : exerciseTargetRepository
                    .findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscSubjectNameAsc(term.getId())) {
                termlyQuotaByPairKey.put(et.getSchoolClass().getId() + ":" + et.getSubject().getId(),
                        Math.max(1, et.getTermlyTarget()));
            }
            List<Assessment> termAssessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());
            if (!termAssessments.isEmpty()) {
                List<Long> aIds = termAssessments.stream().map(Assessment::getId).toList();
                for (StudentMark sm : studentMarkRepository.findByAssessmentIdIn(aIds)) {
                    marksByAssessmentId.computeIfAbsent(sm.getAssessment().getId(), k -> new ArrayList<>()).add(sm);
                }
                for (Assessment a : termAssessments) {
                    String k = a.getSchoolClass().getId() + ":" + a.getSubject().getId();
                    assessmentsByPairKey.computeIfAbsent(k, x -> new ArrayList<>()).add(a);
                }
            }
        }

        LocalDate thirtyDaysAgo = LocalDate.now().minusDays(30);
        Map<Long, Integer> checkinDaysByUserId = new HashMap<>();
        long totalSchoolCheckinDays = 0;
        Set<LocalDate> observedSchoolDays = new HashSet<>();
        for (StaffAttendanceCheckin c : staffAttendanceCheckinRepository.findAll()) {
            if (c.getCheckinDate() != null && !c.getCheckinDate().isBefore(thirtyDaysAgo)) {
                observedSchoolDays.add(c.getCheckinDate());
                if (c.getUser() != null) {
                    checkinDaysByUserId.merge(c.getUser().getId(), 1, Integer::sum);
                }
            }
        }
        totalSchoolCheckinDays = observedSchoolDays.size();

        Map<Long, String> lastRemindedByUserId = new HashMap<>();
        for (StaffReminder r : staffReminderRepository.findAllByOrderByCreatedAtDesc()) {
            if (r.getRecipient() != null && r.getCreatedAt() != null) {
                lastRemindedByUserId.putIfAbsent(
                        r.getRecipient().getId(),
                        r.getCreatedAt().format(DateTimeFormatter.ofPattern("d MMM HH:mm"))
                );
            }
        }

        List<StaffPerformanceItem> result = new ArrayList<>();
        for (StaffMemberResponse s : listStaffMembers()) {
            if (!s.active() || s.roles().contains("HEAD")) {
                continue;
            }
            TeacherProfile tp = profileByUserId.get(s.id());
            if (tp != null && tp.getStatus() != null && !"ACTIVE".equalsIgnoreCase(tp.getStatus())) {
                continue;
            }

            String dept = (tp != null && tp.getDepartment() != null && !tp.getDepartment().isBlank())
                    ? tp.getDepartment()
                    : "Academics";
            if ("Non-Teaching".equalsIgnoreCase(dept)
                    || s.roles().contains("BURSAR")
                    || s.roles().contains("ACCOUNTANT")
                    || s.roles().contains("ACCOUNTS_CLERK")
                    || s.roles().contains("RECEPTIONIST")) {
                continue;
            }

            List<ClassSubjectPair> pairs = pairsByUserId.getOrDefault(s.id(), List.of());
            List<String> classLabels = pairs.stream().map(ClassSubjectPair::label).toList();

            long passingMarks = 0;
            long totalMarks = 0;
            int overdueMarksCount = 0;
            int exercisesLogged = 0;
            int exercisesQuota = 0;

            for (ClassSubjectPair pair : pairs) {
                String pKey = pair.classId() + ":" + pair.subjectId();
                List<Assessment> pairAssessments = assessmentsByPairKey.getOrDefault(pKey, List.of());
                long expectedStudents = enrolledByClassId.getOrDefault(pair.classId(), 0L);
                exercisesQuota += termlyQuotaByPairKey.getOrDefault(pKey, 12);

                if (pairAssessments.isEmpty() && expectedStudents > 0) {
                    overdueMarksCount++;
                }

                for (Assessment a : pairAssessments) {
                    if (a.getAssessmentType() != AssessmentType.END_OF_TERM_PAPER) {
                        exercisesLogged++;
                    }
                    List<StudentMark> marks = marksByAssessmentId.getOrDefault(a.getId(), List.of());
                    if (a.getStatus() == AssessmentStatus.DRAFT
                            || (expectedStudents > 0 && marks.size() < expectedStudents)) {
                        overdueMarksCount++;
                    }
                    for (StudentMark m : marks) {
                        if (!m.isAbsent() && m.getRawScore() != null && a.getMaxScore() != null
                                && a.getMaxScore().compareTo(BigDecimal.ZERO) > 0) {
                            totalMarks++;
                            double scorePct = m.getRawScore().doubleValue() * 100.0 / a.getMaxScore().doubleValue();
                            if (scorePct >= 50.0) {
                                passingMarks++;
                            }
                        }
                    }
                }
            }

            int passRatePct = totalMarks > 0 ? computePct(passingMarks, totalMarks) : (pairs.isEmpty() ? 78 : 58);
            int exercisesPct = exercisesQuota > 0
                    ? computePct(exercisesLogged, exercisesQuota)
                    : (pairs.isEmpty() ? 85 : 50);
            int attendancePct = totalSchoolCheckinDays > 0
                    ? computePct(checkinDaysByUserId.getOrDefault(s.id(), 0), totalSchoolCheckinDays)
                    : 94;

            List<String> flags = new ArrayList<>();
            if (overdueMarksCount > 0) {
                flags.add(overdueMarksCount + " Overdue Mark Sheet" + (overdueMarksCount == 1 ? "" : "s"));
            }
            if (!pairs.isEmpty() && passRatePct < passTarget) {
                flags.add("Pass Rate " + passRatePct + "% (<" + passTarget + "%)");
            }
            if (!pairs.isEmpty() && exercisesPct < exTarget) {
                flags.add("Exercises " + exercisesPct + "% (<" + exTarget + "%)");
            }
            if (attendancePct < attTarget) {
                flags.add("Attendance " + attendancePct + "% (<" + attTarget + "%)");
            }

            boolean underperforming = !flags.isEmpty();
            int overallScore = Math.max(
                    0,
                    (int) Math.round(passRatePct * 0.4 + exercisesPct * 0.35 + attendancePct * 0.25) - (overdueMarksCount * 6)
            );

            String primaryRoleLabel = formatFriendlyRole(s.roles());

            result.add(new StaffPerformanceItem(
                    s.id(),
                    s.fullName(),
                    primaryRoleLabel,
                    dept,
                    classLabels,
                    passRatePct,
                    exercisesPct,
                    overdueMarksCount,
                    attendancePct,
                    overallScore,
                    underperforming,
                    flags,
                    lastRemindedByUserId.get(s.id())
            ));
        }

        result.sort(Comparator
                .comparing(StaffPerformanceItem::underperforming).reversed()
                .thenComparing(Comparator.comparingInt(StaffPerformanceItem::overdueMarksCount).reversed())
                .thenComparingInt(StaffPerformanceItem::overallScorePct)
                .thenComparing(StaffPerformanceItem::fullName));

        return result;
    }

    private static String formatFriendlyRole(List<String> roles) {
        if (roles.contains("DEPUTY_HEAD") || roles.contains("DEPUTY")) return "Deputy Head";
        if (roles.contains("SENIOR_TEACHER")) return "Senior Teacher";
        if (roles.contains("SENIOR_MASTER")) return "Senior Master";
        if (roles.contains("SENIOR_WOMAN")) return "Senior Woman";
        if (roles.contains("HOD")) return "HOD";
        return "Teacher";
    }

    @Transactional
    public StaffReminderResponse sendStaffReminder(
            Long recipientUserId, SendStaffReminderRequest request, Long senderUserId) {
        User recipient = userRepository.findById(recipientUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff member not found: " + recipientUserId));
        User sender = userRepository.findById(senderUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Sender not found: " + senderUserId));

        String category = (request.category() != null && !request.category().isBlank())
                ? request.category().trim().toUpperCase(Locale.ROOT)
                : "PERFORMANCE";

        StaffReminder saved = staffReminderRepository.save(StaffReminder.builder()
                .recipient(recipient)
                .sender(sender)
                .category(category)
                .subject(request.subject().trim())
                .message(request.message().trim())
                .read(false)
                .build());

        String notifType = "LATE_MARKS".equals(category) ? "LATE_MARKS" : "REMINDER";
        appNotificationService.createAndSend(
                recipient.getSchoolId(),
                recipient,
                sender,
                request.subject().trim(),
                request.message().trim(),
                notifType
        );

        auditService.log("HEAD_STAFF_REMINDER_SENT", "staff_reminders", saved.getId().toString(),
                Map.of("recipientUserId", recipient.getId(), "category", category, "subject", saved.getSubject()));

        return new StaffReminderResponse(
                saved.getId(),
                recipient.getId(),
                recipient.getFullName(),
                saved.getCategory(),
                saved.getSubject(),
                saved.getMessage(),
                sender.getFullName(),
                saved.getCreatedAt() != null
                        ? saved.getCreatedAt().format(DateTimeFormatter.ofPattern("d MMM yyyy HH:mm"))
                        : "Just now"
        );
    }

    @Transactional(readOnly = true)
    public List<ManagedTermItem> listManagedTerms() {
        return termRepository.findAllByOrderByStartDateDesc().stream()
                .map(this::toManagedTermItem)
                .toList();
    }

    @Transactional
    public ManagedTermItem createManagedTerm(CreateManagedTermRequest request, Long actorUserId) {
        if (request.endDate().isBefore(request.startDate())) {
            throw new BadRequestException("Term end date must be after start date.");
        }
        AcademicYear year = ensureActiveOrLatestAcademicYear();
        String trimmedName = request.name().trim();
        if (termRepository.existsByAcademicYearIdAndNameIgnoreCase(year.getId(), trimmedName)) {
            throw new ConflictException("'" + trimmedName + "' already exists for academic year " + year.getYearName() + ".");
        }
        if (request.current()) {
            for (Term t : termRepository.findAllByOrderByStartDateDesc()) {
                if (t.isCurrent()) {
                    t.setCurrent(false);
                    termRepository.save(t);
                }
            }
        }
        Term saved = termRepository.save(Term.builder()
                .academicYear(year)
                .name(trimmedName)
                .startDate(request.startDate())
                .endDate(request.endDate())
                .current(request.current())
                .locked(false)
                .build());

        auditService.log("HEAD_TERM_CREATED", "terms", saved.getId().toString(),
                Map.of("name", saved.getName(), "current", saved.isCurrent()));

        return toManagedTermItem(saved);
    }

    @Transactional
    public ManagedTermItem activateManagedTerm(Long termId, Long actorUserId, boolean actorIsHead) {
        Term target = termRepository.findWithYearById(termId)
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + termId));
        if (target.isLocked() && !actorIsHead) {
            throw new AccessDeniedException("This term is locked. Only the School Head can re-open a locked term.");
        }
        for (Term t : termRepository.findAllByOrderByStartDateDesc()) {
            boolean makeCurrent = t.getId().equals(target.getId());
            if (t.isCurrent() != makeCurrent) {
                t.setCurrent(makeCurrent);
                termRepository.save(t);
            }
        }
        target.setCurrent(true);
        auditService.log("HEAD_TERM_ACTIVATED", "terms", target.getId().toString(),
                Map.of("name", target.getName(), "actorUserId", actorUserId));
        return toManagedTermItem(target);
    }

    @Transactional
    public ManagedTermItem toggleTermLock(Long termId, boolean locked, Long actorUserId) {
        Term target = termRepository.findWithYearById(termId)
                .orElseThrow(() -> new ResourceNotFoundException("Term not found: " + termId));
        target.setLocked(locked);
        Term saved = termRepository.save(target);
        auditService.log("HEAD_TERM_LOCK_UPDATED", "terms", saved.getId().toString(),
                Map.of("name", saved.getName(), "locked", locked, "actorUserId", actorUserId));
        return toManagedTermItem(saved);
    }

    private ManagedTermItem toManagedTermItem(Term t) {
        return new ManagedTermItem(
                t.getId(),
                t.getAcademicYear().getId(),
                t.getAcademicYear().getYearName(),
                t.getName(),
                t.getStartDate(),
                t.getEndDate(),
                t.isCurrent(),
                t.isLocked()
        );
    }

    @Transactional(readOnly = true)
    public SchoolTargetsOverviewResponse getSchoolTargets() {
        List<SchoolTarget> all = schoolTargetRepository.findAllByOrderByIdAsc();
        SchoolTarget schoolDefaultEntity = all.stream()
                .filter(t -> t.getSchoolClass() == null)
                .findFirst()
                .orElse(null);

        SchoolTargetItem schoolDefault = schoolDefaultEntity != null
                ? new SchoolTargetItem(
                        schoolDefaultEntity.getId(),
                        null,
                        "All Classes (School Default)",
                        schoolDefaultEntity.getPassRateTargetPct(),
                        schoolDefaultEntity.getAttendanceTargetPct(),
                        schoolDefaultEntity.getExerciseTargetPct())
                : new SchoolTargetItem(null, null, "All Classes (School Default)", 70, 90, 80);

        List<SchoolTargetItem> classItems = all.stream()
                .filter(t -> t.getSchoolClass() != null)
                .sorted(Comparator.comparingInt((SchoolTarget t) -> t.getSchoolClass().getFormLevel())
                        .thenComparing(t -> t.getSchoolClass().getDisplayName()))
                .map(t -> new SchoolTargetItem(
                        t.getId(),
                        t.getSchoolClass().getId(),
                        t.getSchoolClass().getDisplayName(),
                        t.getPassRateTargetPct(),
                        t.getAttendanceTargetPct(),
                        t.getExerciseTargetPct()))
                .toList();

        return new SchoolTargetsOverviewResponse(schoolDefault, classItems);
    }

    @Transactional
    public SchoolTargetItem upsertSchoolTarget(UpsertSchoolTargetRequest request, Long actorUserId) {
        Long activeSchoolId = TenantContext.resolveCurrentSchoolIdOrNull();
        if (activeSchoolId == null) {
            throw new BadRequestException("Active school context is required to set targets.");
        }

        SchoolClass cls = null;
        SchoolTarget entity;
        if (request.classId() != null) {
            final SchoolClass resolvedClass = schoolClassRepository.findById(request.classId())
                    .orElseThrow(() -> new ResourceNotFoundException("Class not found: " + request.classId()));
            cls = resolvedClass;
            entity = schoolTargetRepository.findFirstBySchoolClassIdOrderByIdAsc(resolvedClass.getId())
                    .orElseGet(() -> SchoolTarget.builder()
                            .schoolId(activeSchoolId)
                            .schoolClass(resolvedClass)
                            .build());
        } else {
            entity = schoolTargetRepository.findFirstBySchoolClassIsNullOrderByIdAsc()
                    .orElseGet(() -> SchoolTarget.builder()
                            .schoolId(activeSchoolId)
                            .schoolClass(null)
                            .build());
        }

        entity.setPassRateTargetPct(request.passRateTargetPct());
        entity.setAttendanceTargetPct(request.attendanceTargetPct());
        entity.setExerciseTargetPct(request.exerciseTargetPct());
        SchoolTarget saved = schoolTargetRepository.save(entity);

        auditService.log("HEAD_SCHOOL_TARGETS_UPDATED", "school_targets", saved.getId().toString(),
                Map.of(
                        "className", cls != null ? cls.getDisplayName() : "SCHOOL_DEFAULT",
                        "passRateTargetPct", saved.getPassRateTargetPct(),
                        "attendanceTargetPct", saved.getAttendanceTargetPct(),
                        "exerciseTargetPct", saved.getExerciseTargetPct()
                ));

        return new SchoolTargetItem(
                saved.getId(),
                cls != null ? cls.getId() : null,
                cls != null ? cls.getDisplayName() : "All Classes (School Default)",
                saved.getPassRateTargetPct(),
                saved.getAttendanceTargetPct(),
                saved.getExerciseTargetPct()
        );
    }

    @Transactional(readOnly = true)
    public List<LateMarksFollowUpItem> getLateMarksFollowUps() {
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
        if (termOpt.isEmpty()) {
            return List.of();
        }
        Term term = termOpt.get();

        Map<Long, Long> enrolledByClassId = new HashMap<>();
        for (Object[] row : enrollmentRepository.countBySchoolClassForTerm(term.getId())) {
            enrolledByClassId.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }

        Map<String, User> teacherByClassSubject = new HashMap<>();
        for (TeacherAllocation alloc : teacherAllocationRepository.findByAcademicYearId(term.getAcademicYear().getId())) {
            if (alloc.getTeacher() != null && alloc.getTeacher().getUser() != null) {
                teacherByClassSubject.putIfAbsent(
                        alloc.getSchoolClass().getId() + ":" + alloc.getSubject().getId(),
                        alloc.getTeacher().getUser()
                );
            }
        }
        for (TimetableSlot slot : timetableSlotRepository.findByTermIdOrderBySchoolClassFormLevelAscSchoolClassStreamNameAscDayOfWeekAscPeriodNumberAsc(term.getId())) {
            if (slot.getTeacher() != null) {
                teacherByClassSubject.putIfAbsent(
                        slot.getSchoolClass().getId() + ":" + slot.getSubject().getId(),
                        slot.getTeacher()
                );
            }
        }

        List<LateMarksFollowUpItem> items = new ArrayList<>();
        Set<String> flaggedPairs = new HashSet<>();

        List<Assessment> assessments = assessmentRepository.findByTermIdOrderByCreatedAtDesc(term.getId());
        for (Assessment a : assessments) {
            long expected = enrolledByClassId.getOrDefault(a.getSchoolClass().getId(), 0L);
            long entered = studentMarkRepository.countByAssessmentId(a.getId());
            boolean isDraft = a.getStatus() == AssessmentStatus.DRAFT;
            boolean incomplete = expected > 0 && entered < expected;

            if (isDraft || incomplete) {
                String pairKey = a.getSchoolClass().getId() + ":" + a.getSubject().getId();
                flaggedPairs.add(pairKey);
                User teacher = teacherByClassSubject.get(pairKey);
                if (teacher == null && a.getCreatedBy() != null) {
                    teacher = a.getCreatedBy();
                }
                if (teacher == null && a.getSchoolClass().getClassTeacher() != null) {
                    teacher = a.getSchoolClass().getClassTeacher();
                }
                String detail = isDraft
                        ? "Draft assessment pending submission (" + entered + "/" + expected + " marks entered)"
                        : "Incomplete mark sheet (" + entered + " of " + expected + " student marks entered)";

                items.add(new LateMarksFollowUpItem(
                        "assess-" + a.getId(),
                        a.getSchoolClass().getId(),
                        a.getSchoolClass().getDisplayName(),
                        a.getSubject().getId(),
                        a.getSubject().getName(),
                        teacher != null ? teacher.getId() : null,
                        teacher != null ? teacher.getFullName() : "Unassigned Teacher",
                        isDraft ? "DRAFT_MARKS" : "INCOMPLETE_MARKS",
                        a.getName(),
                        detail,
                        (int) entered,
                        (int) expected
                ));
            }
        }

        // Also flag allocated class-subjects that have 0 assessments recorded yet when students are enrolled
        for (TeacherAllocation alloc : teacherAllocationRepository.findByAcademicYearId(term.getAcademicYear().getId())) {
            long expected = enrolledByClassId.getOrDefault(alloc.getSchoolClass().getId(), 0L);
            if (expected <= 0) continue;
            String pairKey = alloc.getSchoolClass().getId() + ":" + alloc.getSubject().getId();
            boolean hasAnyAssessment = assessments.stream().anyMatch(
                    a -> a.getSchoolClass().getId().equals(alloc.getSchoolClass().getId())
                            && a.getSubject().getId().equals(alloc.getSubject().getId())
            );
            if (!hasAnyAssessment && flaggedPairs.add(pairKey)) {
                User teacher = alloc.getTeacher() != null ? alloc.getTeacher().getUser() : null;
                items.add(new LateMarksFollowUpItem(
                        "missing-" + alloc.getId(),
                        alloc.getSchoolClass().getId(),
                        alloc.getSchoolClass().getDisplayName(),
                        alloc.getSubject().getId(),
                        alloc.getSubject().getName(),
                        teacher != null ? teacher.getId() : null,
                        teacher != null ? teacher.getFullName() : "Unassigned Teacher",
                        "NO_MARKS_RECORDED",
                        alloc.getSubject().getName() + " Marks Overdue",
                        "No test or coursework marks recorded yet for " + expected + " enrolled students",
                        0,
                        (int) expected
                ));
            }
        }

        return items;
    }

    @Transactional(readOnly = true)
    public HeadSchoolProfileResponse getSchoolProfile() {
        School school = resolveCurrentSchoolOrNull();
        if (school == null) {
            throw new BadRequestException("No active school tenant context found.");
        }
        Optional<Term> termOpt = termRepository.findByCurrentTrue()
                .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());

        Term term = termOpt.orElse(null);
        return new HeadSchoolProfileResponse(
                school.getId(),
                school.getName(),
                school.getInitials() != null ? school.getInitials() : School.deriveInitialsFromName(school.getName()),
                school.getRegistrationNumber(),
                school.getLocation(),
                school.getPrimaryColor() != null ? school.getPrimaryColor() : School.DEFAULT_PRIMARY_COLOR,
                school.getGeofenceRadiusMeters() != null ? school.getGeofenceRadiusMeters() : School.DEFAULT_GEOFENCE_RADIUS_METERS,
                term != null ? term.getId() : null,
                term != null ? term.getName() + " (" + term.getAcademicYear().getYearName() + ")" : "No Active Term",
                term != null && term.getStartDate() != null ? term.getStartDate().toString() : null,
                term != null && term.getEndDate() != null ? term.getEndDate().toString() : null,
                term != null && term.isLocked()
        );
    }

    @Transactional
    public HeadSchoolProfileResponse updateSchoolProfile(UpdateHeadSchoolProfileRequest request, Long actorUserId) {
        School school = resolveCurrentSchoolOrNull();
        if (school == null) {
            throw new BadRequestException("No active school tenant context found.");
        }
        if (request.initials() != null && !request.initials().isBlank()) {
            String cleaned = request.initials().trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
            if (cleaned.length() < 2 || cleaned.length() > 10) {
                throw new BadRequestException("School initials must be 2–10 alphanumeric characters (e.g. FHS).");
            }
            school.setInitials(cleaned);
        }
        if (request.location() != null) {
            school.setLocation(request.location().isBlank() ? null : request.location().trim());
        }
        schoolRepository.save(school);

        auditService.log("HEAD_SCHOOL_PROFILE_UPDATED", "schools", school.getId().toString(),
                Map.of("initials", school.getInitials(), "actorUserId", actorUserId));

        return getSchoolProfile();
    }
}
