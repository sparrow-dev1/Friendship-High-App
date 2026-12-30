package com.friendshiphigh.admin;

import com.friendshiphigh.academics.AcademicYear;
import com.friendshiphigh.academics.AcademicYearRepository;
import com.friendshiphigh.academics.Enrollment;
import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.academics.TeacherProfile;
import com.friendshiphigh.academics.TeacherProfileRepository;
import com.friendshiphigh.academics.Term;
import com.friendshiphigh.academics.TermRepository;
import com.friendshiphigh.admin.AdminDtos.AdminCreateTicketRequest;
import com.friendshiphigh.admin.AdminDtos.AdminDashboardSummaryResponse;
import com.friendshiphigh.admin.AdminDtos.AdminOverviewResponse;
import com.friendshiphigh.admin.AdminDtos.AdminResolveRequest;
import com.friendshiphigh.admin.AdminDtos.AdminUpdateUserRequest;
import com.friendshiphigh.admin.AdminDtos.AdminUserItem;
import com.friendshiphigh.admin.AdminDtos.ChangeAdminPasswordRequest;
import com.friendshiphigh.admin.AdminDtos.CreateSupportIssueRequest;
import com.friendshiphigh.admin.AdminDtos.HeadActivationCredentials;
import com.friendshiphigh.admin.AdminDtos.PlatformStatusResponse;
import com.friendshiphigh.admin.AdminDtos.RegisterSchoolRequest;
import com.friendshiphigh.admin.AdminDtos.RegisterSchoolResponse;
import com.friendshiphigh.admin.AdminDtos.ResolveIssueRequest;
import com.friendshiphigh.admin.AdminDtos.ResolvePasswordResetRequest;
import com.friendshiphigh.admin.AdminDtos.SchoolDetailResponse;
import com.friendshiphigh.admin.AdminDtos.SchoolStaffMemberItem;
import com.friendshiphigh.admin.AdminDtos.SchoolStudentItem;
import com.friendshiphigh.admin.AdminDtos.SchoolSummaryItem;
import com.friendshiphigh.admin.AdminDtos.SupportRequestItem;
import com.friendshiphigh.admin.AdminDtos.UpdatePlatformSettingsRequest;
import com.friendshiphigh.admin.AdminDtos.UpdateSchoolRequest;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ConflictException;
import com.friendshiphigh.common.PhoneUtils;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.head.HeadFolder;
import com.friendshiphigh.head.HeadFolderRepository;
import com.friendshiphigh.schools.PlatformSettings;
import com.friendshiphigh.schools.PlatformSettingsRepository;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentRepository;
import com.friendshiphigh.teacher.Department;
import com.friendshiphigh.teacher.DepartmentRepository;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.RoleRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AdminService {

    private static final Set<String> VALID_SCHOOL_TYPES = Set.of("PRIMARY", "HIGH_SCHOOL");
    private static final Set<String> VALID_SCHOOL_STATUSES = Set.of("ACTIVE", "TRIAL", "INACTIVE");
    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "NORMAL", "HIGH", "URGENT");
    private static final Set<String> PLATFORM_ROLES = Set.of("SUPER_ADMIN", "ADMIN");
    private static final Set<String> PORTAL_ROLES = Set.of("STUDENT", "PARENT");
    private static final List<String> ROLE_ORDER = List.of(
            "HEAD", "DEPUTY_HEAD", "DEPUTY", "SENIOR_MASTER", "SENIOR_TEACHER", "SENIOR_WOMAN", "HOD",
            "ACCOUNTANT", "BURSAR", "ACCOUNTS_CLERK", "TEACHER", "RECEPTIONIST", "STUDENT", "PARENT"
    );

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final SupportRequestRepository supportRequestRepository;
    private final SchoolRepository schoolRepository;
    private final PlatformSettingsRepository platformSettingsRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final TeacherProfileRepository teacherProfileRepository;
    private final StudentRepository studentRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final AcademicYearRepository academicYearRepository;
    private final TermRepository termRepository;
    private final DepartmentRepository departmentRepository;
    private final HeadFolderRepository headFolderRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @Value("${paynow.integration-id:}")
    private String paynowIntegrationId;

    @Value("${gemini.api.key:}")
    private String geminiApiKey;

    // --------------------------------------------------------- Multi-Tenant Schools Management

    @Transactional
    public RegisterSchoolResponse registerSchool(RegisterSchoolRequest request, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            String schoolName = request.name().trim();
            String schoolInitials = (request.initials() != null && !request.initials().isBlank())
                    ? request.initials().trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "")
                    : School.deriveInitialsFromName(schoolName);
            if (schoolInitials.length() < 2 || schoolInitials.length() > 10) {
                throw new BadRequestException("School initials must be 2–10 alphanumeric characters (e.g. FHS).");
            }
            String regNum = request.registrationNumber().trim().toUpperCase(Locale.ROOT);
            if (schoolRepository.existsByRegistrationNumberIgnoreCase(regNum)) {
                throw new ConflictException("A school with registration number '" + regNum + "' is already registered.");
            }

            String schoolType = (request.schoolType() != null && !request.schoolType().isBlank())
                    ? request.schoolType().trim().toUpperCase(Locale.ROOT)
                    : "HIGH_SCHOOL";
            if (!VALID_SCHOOL_TYPES.contains(schoolType)) {
                throw new BadRequestException("Unsupported schoolType '" + request.schoolType() + "'. Allowed: PRIMARY, HIGH_SCHOOL");
            }

            String initialStatus = (request.status() != null && !request.status().isBlank())
                    ? request.status().trim().toUpperCase(Locale.ROOT)
                    : "ACTIVE";
            if (!"ACTIVE".equals(initialStatus) && !"TRIAL".equals(initialStatus)) {
                throw new BadRequestException("Initial school status must be ACTIVE or TRIAL");
            }

            String normalizedHeadPhone = PhoneUtils.normalize(request.headPhone());
            if (normalizedHeadPhone == null || normalizedHeadPhone.length() < 7) {
                throw new BadRequestException("Enter a valid Head phone number");
            }
            if (userRepository.existsByPhoneNumber(normalizedHeadPhone)) {
                throw new ConflictException("Phone number '" + normalizedHeadPhone + "' is already assigned to another account.");
            }

            String headFullName = request.headFullName().trim();
            String baseUsername = headFullName.toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9]+", ".")
                    .replaceAll("(^\\.|\\.$)", "");
            if (baseUsername.isBlank()) {
                baseUsername = "head";
            }
            String username = baseUsername;
            int suffix = 1;
            while (userRepository.existsByUsername(username)) {
                username = baseUsername + (++suffix);
            }

            String emailSlug = regNum.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "");
            if (emailSlug.isBlank()) emailSlug = "school";
            String headEmail = (request.headEmail() != null && !request.headEmail().isBlank())
                    ? request.headEmail().trim().toLowerCase(Locale.ROOT)
                    : username + "@" + emailSlug + ".ac.zw";
            if (userRepository.existsByEmail(headEmail)) {
                throw new ConflictException("Email '" + headEmail + "' is already assigned to another account.");
            }

            if ((request.latitude() == null) != (request.longitude() == null)) {
                throw new BadRequestException("Provide both latitude and longitude together, or leave both blank.");
            }
            PlatformSettings defaults = getOrCreatePlatformSettings();
            int fallbackRadius = defaults.getDefaultGeofenceRadiusMeters() != null && defaults.getDefaultGeofenceRadiusMeters() > 0
                    ? defaults.getDefaultGeofenceRadiusMeters()
                    : School.DEFAULT_GEOFENCE_RADIUS_METERS;
            String fallbackColor = defaults.getDefaultPrimaryColor() != null && !defaults.getDefaultPrimaryColor().isBlank()
                    ? defaults.getDefaultPrimaryColor().trim().toUpperCase(Locale.ROOT)
                    : School.DEFAULT_PRIMARY_COLOR;

            int radiusMeters = (request.geofenceRadiusMeters() != null && request.geofenceRadiusMeters() > 0)
                    ? request.geofenceRadiusMeters()
                    : fallbackRadius;
            String primaryColor = (request.primaryColor() != null && !request.primaryColor().isBlank())
                    ? request.primaryColor().trim().toUpperCase(Locale.ROOT)
                    : fallbackColor;

            School savedSchool = schoolRepository.save(School.builder()
                    .name(schoolName)
                    .initials(schoolInitials)
                    .registrationNumber(regNum)
                    .schoolType(schoolType)
                    .location(request.location() != null && !request.location().isBlank() ? request.location().trim() : null)
                    .latitude(request.latitude())
                    .longitude(request.longitude())
                    .geofenceRadiusMeters(radiusMeters)
                    .primaryColor(primaryColor)
                    .status(initialStatus)
                    .maxUsers(request.maxUsers())
                    .build());

            Role headRole = roleRepository.findByName("HEAD")
                    .orElseThrow(() -> new ResourceNotFoundException("Role HEAD not found"));

            String tempPassword = generateTemporaryPassword("Head");
            User headUser = userRepository.save(User.builder()
                    .schoolId(savedSchool.getId())
                    .username(username)
                    .email(headEmail)
                    .phoneNumber(normalizedHeadPhone)
                    .passwordHash(passwordEncoder.encode(tempPassword))
                    .fullName(headFullName)
                    .active(true)
                    .roles(new HashSet<>(Set.of(headRole)))
                    .build());

            String staffId = (request.headStaffId() != null && !request.headStaffId().isBlank())
                    ? request.headStaffId().trim().toUpperCase(Locale.ROOT)
                    : regNum + "-HEAD-" + LocalDate.now().getYear();

            teacherProfileRepository.save(TeacherProfile.builder()
                    .schoolId(savedSchool.getId())
                    .user(headUser)
                    .employeeNumber(staffId)
                    .phone(normalizedHeadPhone)
                    .department("Administration")
                    .employmentType("PERMANENT")
                    .status("ACTIVE")
                    .active(true)
                    .build());

            seedStarterSchoolWorkspace(savedSchool.getId(), headUser);

            Map<String, Object> audit = new LinkedHashMap<>();
            audit.put("schoolId", savedSchool.getId());
            audit.put("schoolName", savedSchool.getName());
            audit.put("registrationNumber", savedSchool.getRegistrationNumber());
            audit.put("status", savedSchool.getStatus());
            audit.put("headUsername", headUser.getUsername());
            audit.put("adminUserId", adminUserId);
            auditService.log("SUPER_ADMIN_SCHOOL_REGISTERED", "schools", savedSchool.getId().toString(), audit);

            SchoolSummaryItem summary = new SchoolSummaryItem(
                    savedSchool.getId(),
                    savedSchool.getName(),
                    savedSchool.getInitials(),
                    savedSchool.getRegistrationNumber(),
                    savedSchool.getSchoolType(),
                    savedSchool.getLocation(),
                    savedSchool.getLatitude(),
                    savedSchool.getLongitude(),
                    savedSchool.getGeofenceRadiusMeters() != null ? savedSchool.getGeofenceRadiusMeters() : School.DEFAULT_GEOFENCE_RADIUS_METERS,
                    savedSchool.getPrimaryColor() != null ? savedSchool.getPrimaryColor() : School.DEFAULT_PRIMARY_COLOR,
                    savedSchool.getStatus(),
                    savedSchool.getMaxUsers(),
                    headUser.getId(),
                    headUser.getFullName(),
                    headUser.getEmail(),
                    headUser.getPhoneNumber(),
                    1L,
                    1L,
                    0L,
                    1L,
                    1L,
                    0L,
                    savedSchool.getCreatedAt() != null ? savedSchool.getCreatedAt().toString() : null
            );

            HeadActivationCredentials creds = new HeadActivationCredentials(
                    headUser.getId(),
                    headUser.getFullName(),
                    headUser.getUsername(),
                    headUser.getEmail(),
                    headUser.getPhoneNumber(),
                    staffId,
                    tempPassword
            );

            return new RegisterSchoolResponse(summary, creds);
        });
    }

    @Transactional(readOnly = true)
    public List<SchoolSummaryItem> listSchools() {
        return TenantContext.runBypassingTenantFilter(() -> {
            List<School> schools = schoolRepository.findAllByOrderByNameAsc();
            List<User> allUsers = userRepository.findAllByOrderByFullNameAsc();
            List<Student> allStudents = studentRepository.findAllByOrderByCreatedAtDesc();
            List<SupportRequest> openRequests = supportRequestRepository.findByStatusOrderByCreatedAtDesc("OPEN");

            Map<Long, List<User>> usersBySchool = new HashMap<>();
            for (User u : allUsers) {
                if (u.getSchoolId() != null) {
                    usersBySchool.computeIfAbsent(u.getSchoolId(), k -> new ArrayList<>()).add(u);
                }
            }

            Map<Long, Long> activeStudentsBySchool = new HashMap<>();
            for (Student st : allStudents) {
                if (st.getSchoolId() != null && "ACTIVE".equalsIgnoreCase(st.getStatus())) {
                    activeStudentsBySchool.merge(st.getSchoolId(), 1L, Long::sum);
                }
            }

            Map<Long, Long> openTicketsBySchool = new HashMap<>();
            for (SupportRequest req : openRequests) {
                Long sid = resolveRequestSchoolId(req);
                if (sid != null) {
                    openTicketsBySchool.merge(sid, 1L, Long::sum);
                }
            }

            List<SchoolSummaryItem> items = new ArrayList<>(schools.size());
            for (School school : schools) {
                List<User> schoolUsers = usersBySchool.getOrDefault(school.getId(), List.of());
                items.add(buildSchoolSummary(
                        school,
                        schoolUsers,
                        activeStudentsBySchool.getOrDefault(school.getId(), 0L),
                        openTicketsBySchool.getOrDefault(school.getId(), 0L)
                ));
            }
            return items;
        });
    }

    @Transactional(readOnly = true)
    public SchoolDetailResponse getSchoolDetail(Long schoolId, String searchQuery, String roleFilter) {
        return TenantContext.runBypassingTenantFilter(() -> {
            School school = schoolRepository.findById(schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));

            List<User> schoolUsers = userRepository.findBySchoolIdOrderByFullNameAsc(schoolId);
            List<Student> schoolStudents = studentRepository.findBySchoolIdOrderByLastNameAscFirstNameAsc(schoolId);
            List<SupportRequest> schoolRequests = supportRequestRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId);
            long openTickets = schoolRequests.stream().filter(r -> "OPEN".equalsIgnoreCase(r.getStatus())).count();
            long activeStudentsCount = schoolStudents.stream().filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus())).count();

            SchoolSummaryItem summary = buildSchoolSummary(school, schoolUsers, activeStudentsCount, openTickets);

            Map<Long, TeacherProfile> profileByUserId = new HashMap<>();
            for (TeacherProfile tp : teacherProfileRepository.findBySchoolIdOrderByIdAsc(schoolId)) {
                if (tp.getUser() != null) {
                    profileByUserId.put(tp.getUser().getId(), tp);
                }
            }

            String q = searchQuery != null ? searchQuery.trim().toLowerCase(Locale.ROOT) : "";
            String roleFilterNorm = (roleFilter != null && !roleFilter.isBlank() && !"ALL".equalsIgnoreCase(roleFilter))
                    ? roleFilter.trim().toUpperCase(Locale.ROOT)
                    : null;

            List<SchoolStaffMemberItem> staffItems = new ArrayList<>();
            for (User u : schoolUsers) {
                List<String> roles = u.getRoles().stream().map(Role::getName).toList();
                if (roles.stream().anyMatch(PLATFORM_ROLES::contains)) {
                    continue;
                }
                boolean isPortalOnly = !roles.isEmpty() && roles.stream().allMatch(PORTAL_ROLES::contains);
                if (isPortalOnly) {
                    continue;
                }
                String primaryRole = resolvePrimaryRoleName(roles);
                if (roleFilterNorm != null && !roles.contains(roleFilterNorm) && !roleFilterNorm.equals(primaryRole)) {
                    continue;
                }

                TeacherProfile tp = profileByUserId.get(u.getId());
                String staffId = tp != null && tp.getEmployeeNumber() != null && !tp.getEmployeeNumber().isBlank()
                        ? tp.getEmployeeNumber()
                        : String.format("STF-%04d", u.getId());
                String dept = tp != null && tp.getDepartment() != null && !tp.getDepartment().isBlank()
                        ? tp.getDepartment()
                        : "Administration";

                if (!q.isEmpty()) {
                    boolean matches = containsIgnoreCase(u.getFullName(), q)
                            || containsIgnoreCase(u.getUsername(), q)
                            || containsIgnoreCase(u.getPhoneNumber(), q)
                            || containsIgnoreCase(u.getEmail(), q)
                            || containsIgnoreCase(staffId, q)
                            || containsIgnoreCase(primaryRole, q);
                    if (!matches) continue;
                }

                staffItems.add(new SchoolStaffMemberItem(
                        u.getId(),
                        u.getFullName(),
                        u.getUsername(),
                        u.getEmail(),
                        u.getPhoneNumber(),
                        staffId,
                        dept,
                        roles.stream().sorted().toList(),
                        primaryRole,
                        u.getLeadershipTitle(),
                        u.isActive()
                ));
            }
            staffItems.sort(Comparator
                    .comparingInt((SchoolStaffMemberItem item) -> {
                        int idx = ROLE_ORDER.indexOf(item.primaryRole());
                        return idx >= 0 ? idx : 99;
                    })
                    .thenComparing(SchoolStaffMemberItem::fullName));

            // Map active class name per student for current term
            Map<Long, String> classByStudentId = new HashMap<>();
            Optional<Term> currentTerm = termRepository.findByCurrentTrue()
                    .or(() -> termRepository.findAllByOrderByStartDateDesc().stream().findFirst());
            if (currentTerm.isPresent()) {
                for (Enrollment e : enrollmentRepository.findBySchoolIdAndTermId(schoolId, currentTerm.get().getId())) {
                    if (e.getStudent() != null && e.getSchoolClass() != null) {
                        classByStudentId.put(e.getStudent().getId(), e.getSchoolClass().getDisplayName());
                    }
                }
            }

            List<SchoolStudentItem> studentItems = new ArrayList<>();
            for (Student st : schoolStudents) {
                String fullName = (st.getFirstName() + " " + st.getLastName()).trim();
                String className = classByStudentId.getOrDefault(st.getId(), "Unassigned");
                String guardianPhone = st.getGuardians().stream()
                        .filter(StudentGuardian::isPrimaryContact)
                        .findFirst()
                        .or(() -> st.getGuardians().stream().findFirst())
                        .map(g -> g.getParent() != null ? g.getParent().getPhonePrimary() : null)
                        .orElse(null);

                if (!q.isEmpty()) {
                    boolean matches = containsIgnoreCase(fullName, q)
                            || containsIgnoreCase(st.getAdmissionNumber(), q)
                            || containsIgnoreCase(className, q)
                            || containsIgnoreCase(guardianPhone, q);
                    if (!matches) continue;
                }

                studentItems.add(new SchoolStudentItem(
                        st.getId(),
                        st.getAdmissionNumber(),
                        fullName,
                        st.getGender(),
                        className,
                        st.getStatus(),
                        guardianPhone
                ));
            }

            return new SchoolDetailResponse(summary, staffItems, studentItems);
        });
    }

    @Transactional
    public SchoolSummaryItem updateSchool(Long schoolId, UpdateSchoolRequest request, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            School school = schoolRepository.findById(schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));

            if (request.name() != null && !request.name().isBlank()) {
                school.setName(request.name().trim());
            }
            if (request.initials() != null && !request.initials().isBlank()) {
                String cleanedInitials = request.initials().trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
                if (cleanedInitials.length() < 2 || cleanedInitials.length() > 10) {
                    throw new BadRequestException("School initials must be 2–10 alphanumeric characters (e.g. FHS).");
                }
                school.setInitials(cleanedInitials);
            }
            if (request.schoolType() != null && !request.schoolType().isBlank()) {
                String st = request.schoolType().trim().toUpperCase(Locale.ROOT);
                if (!VALID_SCHOOL_TYPES.contains(st)) {
                    throw new BadRequestException("Unsupported schoolType '" + request.schoolType() + "'");
                }
                school.setSchoolType(st);
            }
            if (request.location() != null) {
                school.setLocation(request.location().isBlank() ? null : request.location().trim());
            }
            if (request.latitude() != null || request.longitude() != null) {
                if (request.latitude() == null || request.longitude() == null) {
                    throw new BadRequestException("Provide both latitude and longitude together.");
                }
                school.setLatitude(request.latitude());
                school.setLongitude(request.longitude());
            }
            if (request.geofenceRadiusMeters() != null) {
                school.setGeofenceRadiusMeters(request.geofenceRadiusMeters());
            }
            if (request.primaryColor() != null && !request.primaryColor().isBlank()) {
                school.setPrimaryColor(request.primaryColor().trim().toUpperCase(Locale.ROOT));
            }
            if (request.status() != null && !request.status().isBlank()) {
                String nextStatus = request.status().trim().toUpperCase(Locale.ROOT);
                if (!VALID_SCHOOL_STATUSES.contains(nextStatus)) {
                    throw new BadRequestException("Unsupported school status: " + request.status());
                }
                school.setStatus(nextStatus);
            }

            School saved = schoolRepository.save(school);

            Map<String, Object> audit = new LinkedHashMap<>();
            audit.put("schoolName", saved.getName());
            audit.put("primaryColor", saved.getPrimaryColor());
            audit.put("geofenceRadiusMeters", saved.getGeofenceRadiusMeters());
            if (saved.getLatitude() != null) audit.put("latitude", saved.getLatitude());
            if (saved.getLongitude() != null) audit.put("longitude", saved.getLongitude());
            audit.put("adminUserId", adminUserId);
            auditService.log("SUPER_ADMIN_SCHOOL_UPDATED", "schools", saved.getId().toString(), audit);

            List<User> schoolUsers = userRepository.findBySchoolIdOrderByFullNameAsc(schoolId);
            long activeStudents = studentRepository.findBySchoolIdOrderByLastNameAscFirstNameAsc(schoolId)
                    .stream().filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus())).count();
            long openTickets = supportRequestRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId)
                    .stream().filter(r -> "OPEN".equalsIgnoreCase(r.getStatus())).count();

            return buildSchoolSummary(saved, schoolUsers, activeStudents, openTickets);
        });
    }

    @Transactional
    public SchoolSummaryItem updateSchoolStatus(Long schoolId, String statusRaw, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            School school = schoolRepository.findById(schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));

            String nextStatus = statusRaw.trim().toUpperCase(Locale.ROOT);
            if (!VALID_SCHOOL_STATUSES.contains(nextStatus)) {
                throw new BadRequestException("Unsupported school status '" + statusRaw + "'. Allowed: ACTIVE, TRIAL, INACTIVE");
            }

            String previousStatus = school.getStatus();
            school.setStatus(nextStatus);
            School saved = schoolRepository.save(school);

            auditService.log("SUPER_ADMIN_SCHOOL_STATUS_UPDATED", "schools", saved.getId().toString(),
                    Map.of(
                            "schoolName", saved.getName(),
                            "previousStatus", previousStatus,
                            "newStatus", nextStatus,
                            "adminUserId", adminUserId
                    ));

            List<User> schoolUsers = userRepository.findBySchoolIdOrderByFullNameAsc(schoolId);
            long activeStudents = studentRepository.findBySchoolIdOrderByLastNameAscFirstNameAsc(schoolId)
                    .stream().filter(s -> "ACTIVE".equalsIgnoreCase(s.getStatus())).count();
            long openTickets = supportRequestRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId)
                    .stream().filter(r -> "OPEN".equalsIgnoreCase(r.getStatus())).count();

            return buildSchoolSummary(saved, schoolUsers, activeStudents, openTickets);
        });
    }

    // --------------------------------------------------------- Global Dashboard & Support Queue

    @Transactional(readOnly = true)
    public AdminDashboardSummaryResponse getDashboardSummary(Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            String adminName = userRepository.findById(adminUserId)
                    .map(User::getFullName)
                    .orElse("System Administrator");

            List<School> schools = schoolRepository.findAllByOrderByNameAsc();
            Map<Long, String> schoolNames = new HashMap<>();
            long activeSchools = 0;
            long trialSchools = 0;
            long inactiveSchools = 0;
            for (School s : schools) {
                schoolNames.put(s.getId(), s.getName());
                if ("INACTIVE".equalsIgnoreCase(s.getStatus())) {
                    inactiveSchools++;
                } else if ("TRIAL".equalsIgnoreCase(s.getStatus())) {
                    trialSchools++;
                    activeSchools++; // Trial schools are operational
                } else {
                    activeSchools++;
                }
            }

            long pendingPasswordResets = supportRequestRepository.countByStatusAndRequestType("OPEN", "PASSWORD_RESET");
            long openStaffIssues = supportRequestRepository.countByStatusAndRequestType("OPEN", "SUPPORT_ISSUE");
            long resolvedTotal = supportRequestRepository.countByStatus("RESOLVED");

            List<User> allUsers = userRepository.findAllByOrderByFullNameAsc();
            long totalUsers = 0;
            long totalActiveUsers = 0;
            for (User u : allUsers) {
                boolean isSuper = u.getRoles().stream().map(Role::getName).anyMatch("SUPER_ADMIN"::equals);
                if (isSuper && u.getSchoolId() == null) {
                    continue;
                }
                totalUsers++;
                if (u.isActive()) {
                    totalActiveUsers++;
                }
            }

            List<SupportRequestItem> recentOpen = supportRequestRepository
                    .findByStatusOrderByCreatedAtDesc("OPEN")
                    .stream()
                    .limit(10)
                    .map(r -> toItem(r, schoolNames, null))
                    .toList();

            PlatformSettings settings = getOrCreatePlatformSettings();

            return new AdminDashboardSummaryResponse(
                    adminName,
                    activeSchools,
                    trialSchools,
                    inactiveSchools,
                    schools.size(),
                    pendingPasswordResets,
                    openStaffIssues,
                    resolvedTotal,
                    totalActiveUsers,
                    totalUsers,
                    settings.isMaintenanceMode(),
                    settings.getMaintenanceBanner(),
                    recentOpen
            );
        });
    }

    @Transactional(readOnly = true)
    public AdminOverviewResponse getOverview(Long adminUserId) {
        AdminDashboardSummaryResponse summary = getDashboardSummary(adminUserId);
        return new AdminOverviewResponse(
                summary.adminName(),
                summary.activeSchools(),
                summary.totalSchools(),
                summary.pendingPasswordResets(),
                summary.openStaffIssues(),
                summary.resolvedTickets(),
                summary.totalUsers(),
                summary.totalActiveUsers(),
                Math.max(0L, summary.totalUsers() - summary.totalActiveUsers()),
                summary.recentOpenRequests()
        );
    }

    @Transactional(readOnly = true)
    public List<SupportRequestItem> listRequests(Long schoolId, String status, String type) {
        return TenantContext.runBypassingTenantFilter(() -> {
            Map<Long, String> schoolNames = loadSchoolNameMap();
            List<SupportRequest> all;
            if (schoolId != null) {
                all = supportRequestRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId);
            } else if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                all = supportRequestRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(Locale.ROOT));
            } else {
                all = supportRequestRepository.findAllByOrderByCreatedAtDesc();
            }

            String statusNorm = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                    ? status.trim().toUpperCase(Locale.ROOT)
                    : null;
            String typeNorm = (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type))
                    ? type.trim().toUpperCase(Locale.ROOT)
                    : null;

            return all.stream()
                    .filter(r -> statusNorm == null || statusNorm.equalsIgnoreCase(r.getStatus()))
                    .filter(r -> typeNorm == null || typeNorm.equalsIgnoreCase(r.getRequestType()))
                    .map(r -> toItem(r, schoolNames, null))
                    .toList();
        });
    }

    @Transactional
    public SupportRequestItem createAdminTicket(AdminCreateTicketRequest request, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            School school = schoolRepository.findById(request.schoolId())
                    .orElseThrow(() -> new ResourceNotFoundException("School not found: " + request.schoolId()));

            User linkedUser = null;
            if (request.userId() != null) {
                linkedUser = userRepository.findById(request.userId()).orElse(null);
            } else if (request.requesterIdentifier() != null && !request.requesterIdentifier().isBlank()) {
                linkedUser = resolveUserByIdentifier(request.requesterIdentifier().trim());
            }

            String requestType = (request.requestType() != null && !request.requestType().isBlank())
                    ? request.requestType().trim().toUpperCase(Locale.ROOT)
                    : "SUPPORT_ISSUE";
            if (!"PASSWORD_RESET".equals(requestType) && !"SUPPORT_ISSUE".equals(requestType)) {
                requestType = "SUPPORT_ISSUE";
            }

            String category = (request.category() != null && !request.category().isBlank())
                    ? request.category().trim().toUpperCase(Locale.ROOT)
                    : ("PASSWORD_RESET".equals(requestType) ? "PASSWORD_RESET" : "GENERAL");

            String priority = (request.priority() != null && !request.priority().isBlank())
                    ? request.priority().trim().toUpperCase(Locale.ROOT)
                    : "NORMAL";
            if (!VALID_PRIORITIES.contains(priority)) {
                priority = "NORMAL";
            }

            String identifier = request.requesterIdentifier() != null && !request.requesterIdentifier().isBlank()
                    ? request.requesterIdentifier().trim()
                    : (linkedUser != null
                            ? (linkedUser.getPhoneNumber() != null ? linkedUser.getPhoneNumber() : linkedUser.getUsername())
                            : school.getRegistrationNumber());

            String requesterName = request.requesterName() != null && !request.requesterName().isBlank()
                    ? request.requesterName().trim()
                    : (linkedUser != null ? linkedUser.getFullName() : school.getName() + " Staff");

            SupportRequest saved = supportRequestRepository.save(SupportRequest.builder()
                    .schoolId(school.getId())
                    .user(linkedUser)
                    .requestType(requestType)
                    .requesterIdentifier(identifier)
                    .requesterName(requesterName)
                    .category(category)
                    .priority(priority)
                    .subject(request.subject().trim())
                    .description(request.description() != null && !request.description().isBlank()
                            ? request.description().trim()
                            : null)
                    .status("OPEN")
                    .build());

            auditService.log("SUPER_ADMIN_TICKET_CREATED", "support_requests", saved.getId().toString(),
                    Map.of(
                            "schoolId", school.getId(),
                            "schoolName", school.getName(),
                            "requestType", requestType,
                            "priority", priority,
                            "adminUserId", adminUserId
                    ));

            return toItem(saved, Map.of(school.getId(), school.getName()), null);
        });
    }

    @Transactional
    public SupportRequestItem resolveRequestUnified(Long requestId, AdminResolveRequest request, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            SupportRequest ticket = supportRequestRepository.findById(requestId)
                    .orElseThrow(() -> new ResourceNotFoundException("Request not found: " + requestId));

            Map<Long, String> schoolNames = loadSchoolNameMap();
            User admin = userRepository.findById(adminUserId).orElse(null);

            String issuedTempPassword = null;
            if ("PASSWORD_RESET".equalsIgnoreCase(ticket.getRequestType())) {
                User target = ticket.getUser();
                if (target == null) {
                    target = resolveUserByIdentifier(ticket.getRequesterIdentifier());
                }
                if (target == null) {
                    throw new BadRequestException("No matching user account found for '" + ticket.getRequesterIdentifier() + "'.");
                }
                issuedTempPassword = (request != null && request.newPassword() != null && !request.newPassword().isBlank())
                        ? request.newPassword().trim()
                        : generateTemporaryPassword("Reset");
                if (issuedTempPassword.length() < 6) {
                    throw new BadRequestException("Temporary password must be at least 6 characters.");
                }
                target.setPasswordHash(passwordEncoder.encode(issuedTempPassword));
                userRepository.save(target);
                ticket.setUser(target);
                if (ticket.getSchoolId() == null && target.getSchoolId() != null) {
                    ticket.setSchoolId(target.getSchoolId());
                }
            }

            String note = (request != null && request.resolutionNote() != null && !request.resolutionNote().isBlank())
                    ? request.resolutionNote().trim()
                    : ("PASSWORD_RESET".equalsIgnoreCase(ticket.getRequestType())
                            ? "Password reset approved by Super Admin."
                            : "Resolved by Super Admin.");

            ticket.setStatus("RESOLVED");
            ticket.setResolutionNote(note);
            ticket.setResolvedBy(admin);
            ticket.setResolvedAt(OffsetDateTime.now());
            SupportRequest saved = supportRequestRepository.save(ticket);

            auditService.log("SUPER_ADMIN_REQUEST_RESOLVED", "support_requests", saved.getId().toString(),
                    Map.of(
                            "requestType", saved.getRequestType(),
                            "adminUserId", adminUserId
                    ));

            return toItem(saved, schoolNames, issuedTempPassword);
        });
    }

    @Transactional
    public SupportRequestItem submitStaffIssue(Long userId, CreateSupportIssueRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        String category = (request.category() != null && !request.category().isBlank())
                ? request.category().trim().toUpperCase(Locale.ROOT)
                : "GENERAL";

        String identifier = (user.getPhoneNumber() != null && !user.getPhoneNumber().isBlank())
                ? user.getPhoneNumber()
                : user.getUsername();

        SupportRequest saved = supportRequestRepository.save(SupportRequest.builder()
                .schoolId(user.getSchoolId())
                .user(user)
                .requestType("SUPPORT_ISSUE")
                .requesterIdentifier(identifier)
                .requesterName(user.getFullName())
                .category(category)
                .priority("NORMAL")
                .subject(request.subject().trim())
                .description(request.description() != null ? request.description().trim() : null)
                .status("OPEN")
                .build());

        auditService.log("STAFF_SUPPORT_ISSUE_CREATED", "support_requests", saved.getId().toString(),
                Map.of("userId", user.getId(), "category", category, "subject", saved.getSubject()));

        Map<Long, String> schoolNames = user.getSchoolId() != null
                ? schoolRepository.findById(user.getSchoolId()).map(s -> Map.of(s.getId(), s.getName())).orElse(Map.of())
                : Map.of();

        return toItem(saved, schoolNames, null);
    }

    @Transactional(readOnly = true)
    public List<SupportRequestItem> listMyIssues(Long userId) {
        Map<Long, String> schoolNames = loadSchoolNameMap();
        return supportRequestRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(r -> toItem(r, schoolNames, null))
                .toList();
    }

    @Transactional
    public SupportRequestItem resolvePasswordReset(Long requestId, ResolvePasswordResetRequest request, Long adminUserId) {
        return resolveRequestUnified(
                requestId,
                new AdminResolveRequest(request.newPassword(), request.resolutionNote()),
                adminUserId
        );
    }

    @Transactional
    public SupportRequestItem resolveIssue(Long requestId, ResolveIssueRequest request, Long adminUserId) {
        return resolveRequestUnified(
                requestId,
                new AdminResolveRequest(null, request != null ? request.resolutionNote() : null),
                adminUserId
        );
    }

    // --------------------------------------------------------- Users & Platform Controls

    @Transactional(readOnly = true)
    public List<AdminUserItem> listUsers() {
        return TenantContext.runBypassingTenantFilter(() -> {
            Map<Long, String> schoolNames = loadSchoolNameMap();
            return userRepository.findAllByOrderByFullNameAsc()
                    .stream()
                    .map(u -> toUserItem(u, schoolNames))
                    .toList();
        });
    }

    @Transactional
    public String resetUserPassword(Long targetUserId, String newPassword, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            User target = userRepository.findById(targetUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));
            target.setPasswordHash(passwordEncoder.encode(newPassword.trim()));
            userRepository.save(target);

            auditService.log("ADMIN_USER_PASSWORD_RESET", "users", target.getId().toString(),
                    Map.of("targetUsername", target.getUsername(), "adminUserId", adminUserId));

            return "Password reset for " + target.getFullName() + ".";
        });
    }

    @Transactional
    public AdminUserItem updateUser(Long targetUserId, AdminUpdateUserRequest request, Long adminUserId) {
        return TenantContext.runBypassingTenantFilter(() -> {
            User target = userRepository.findWithRolesById(targetUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

            if (request.phoneNumber() != null) {
                String normalized = PhoneUtils.normalize(request.phoneNumber());
                if (normalized != null && !normalized.equals(target.getPhoneNumber())) {
                    if (userRepository.existsByPhoneNumber(normalized)) {
                        throw new ConflictException("Phone number '" + normalized + "' is already assigned to another account.");
                    }
                    target.setPhoneNumber(normalized);
                }
            }

            if (request.active() != null) {
                target.setActive(request.active());
            }

            if (request.role() != null && !request.role().isBlank()) {
                String normalizedRole = request.role().trim().toUpperCase(Locale.ROOT);
                Role role = roleRepository.findByName(normalizedRole)
                        .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + normalizedRole));
                target.setRoles(new HashSet<>(Set.of(role)));
            }

            User saved = userRepository.save(target);
            auditService.log("ADMIN_USER_UPDATED", "users", saved.getId().toString(),
                    Map.of("adminUserId", adminUserId, "active", saved.isActive()));

            return toUserItem(saved, loadSchoolNameMap());
        });
    }

    @Transactional(readOnly = true)
    public PlatformStatusResponse getPlatformStatus() {
        return TenantContext.runBypassingTenantFilter(() -> {
            List<School> schools = schoolRepository.findAllByOrderByNameAsc();
            long activeSchools = schools.stream()
                    .filter(s -> !"INACTIVE".equalsIgnoreCase(s.getStatus()))
                    .count();
            PlatformSettings settings = getOrCreatePlatformSettings();

            boolean paynowReady = paynowIntegrationId != null && !paynowIntegrationId.isBlank();
            boolean geminiReady = geminiApiKey != null && !geminiApiKey.isBlank();

            int defaultRadius = settings.getDefaultGeofenceRadiusMeters() != null && settings.getDefaultGeofenceRadiusMeters() > 0
                    ? settings.getDefaultGeofenceRadiusMeters()
                    : School.DEFAULT_GEOFENCE_RADIUS_METERS;
            String defaultColor = settings.getDefaultPrimaryColor() != null && !settings.getDefaultPrimaryColor().isBlank()
                    ? settings.getDefaultPrimaryColor().trim().toUpperCase(Locale.ROOT)
                    : School.DEFAULT_PRIMARY_COLOR;

            return new PlatformStatusResponse(
                    "UP",
                    "UP",
                    paynowReady,
                    geminiReady,
                    settings.isMaintenanceMode(),
                    settings.getMaintenanceBanner(),
                    defaultRadius,
                    defaultColor,
                    activeSchools,
                    schools.size(),
                    Instant.now().toString()
            );
        });
    }

    @Transactional
    public PlatformStatusResponse updatePlatformSettings(UpdatePlatformSettingsRequest request, Long adminUserId) {
        PlatformSettings settings = platformSettingsRepository.findById(1L)
                .orElseGet(() -> PlatformSettings.builder()
                        .id(1L)
                        .maintenanceMode(false)
                        .maintenanceBanner("Scheduled platform maintenance is currently in progress.")
                        .build());

        if (request.maintenanceMode() != null) {
            settings.setMaintenanceMode(request.maintenanceMode());
        }
        if (request.maintenanceBanner() != null) {
            settings.setMaintenanceBanner(request.maintenanceBanner().trim());
        }
        if (request.defaultGeofenceRadiusMeters() != null) {
            settings.setDefaultGeofenceRadiusMeters(request.defaultGeofenceRadiusMeters());
        }
        if (request.defaultPrimaryColor() != null && !request.defaultPrimaryColor().isBlank()) {
            settings.setDefaultPrimaryColor(request.defaultPrimaryColor().trim().toUpperCase(Locale.ROOT));
        }
        platformSettingsRepository.save(settings);

        auditService.log("SUPER_ADMIN_PLATFORM_SETTINGS_UPDATED", "platform_settings", "1",
                Map.of(
                        "maintenanceMode", settings.isMaintenanceMode(),
                        "defaultGeofenceRadiusMeters", settings.getDefaultGeofenceRadiusMeters(),
                        "defaultPrimaryColor", settings.getDefaultPrimaryColor(),
                        "adminUserId", adminUserId
                ));

        return getPlatformStatus();
    }

    @Transactional
    public String changeOwnPassword(Long adminUserId, ChangeAdminPasswordRequest request) {
        return TenantContext.runBypassingTenantFilter(() -> {
            User admin = userRepository.findById(adminUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("Admin account not found"));

            if (!passwordEncoder.matches(request.currentPassword(), admin.getPasswordHash())) {
                throw new BadRequestException("Current password is incorrect.");
            }
            admin.setPasswordHash(passwordEncoder.encode(request.newPassword().trim()));
            userRepository.save(admin);

            auditService.log("SUPER_ADMIN_OWN_PASSWORD_CHANGED", "users", admin.getId().toString(),
                    Map.of("username", admin.getUsername()));

            return "Password updated successfully.";
        });
    }

    // --------------------------------------------------------- Internal Helpers

    private void seedStarterSchoolWorkspace(Long schoolId, User headUser) {
        List<String[]> defaultDepts = List.of(
                new String[]{"SCIENCES", "Sciences"},
                new String[]{"COMMERCIALS", "Commercials"},
                new String[]{"HUMANITIES", "Humanities"},
                new String[]{"LANGUAGES", "Languages"},
                new String[]{"PRACTICALS", "Practicals 1 & 2"},
                new String[]{"GUIDANCE", "Guidance & Counseling"},
                new String[]{"SPORTS", "Sports"}
        );
        List<Department> deptsToSave = new ArrayList<>();
        for (String[] pair : defaultDepts) {
            deptsToSave.add(Department.builder()
                    .schoolId(schoolId)
                    .code(pair[0])
                    .name(pair[1])
                    .active(true)
                    .build());
        }
        departmentRepository.saveAll(deptsToSave);

        int currentYearNum = LocalDate.now().getYear();
        AcademicYear starterYear = academicYearRepository.save(AcademicYear.builder()
                .schoolId(schoolId)
                .yearName(String.valueOf(currentYearNum))
                .startDate(LocalDate.of(currentYearNum, 1, 1))
                .endDate(LocalDate.of(currentYearNum, 12, 31))
                .current(true)
                .build());

        termRepository.save(Term.builder()
                .schoolId(schoolId)
                .academicYear(starterYear)
                .name("Term 1")
                .startDate(LocalDate.of(currentYearNum, 1, 12))
                .endDate(LocalDate.of(currentYearNum, 4, 10))
                .current(true)
                .locked(false)
                .build());

        List<HeadFolder> foldersToSave = List.of(
                HeadFolder.builder().schoolId(schoolId).name("Staff").description("Staff appointments, memos, and HR correspondence").scope("HEAD").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Official Letters").description("Drafted and signed school letters and notices").scope("HEAD").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Ministry Circulars").description("Ministry of Primary and Secondary Education circulars").scope("HEAD").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Timetables").description("Master class and teacher timetables").scope("DEPUTY").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Exam Schedules").description("Internal tests and ZIMSEC examination timetables").scope("DEPUTY").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Relief Rosters").description("Daily relief cover allocations for absent staff").scope("DEPUTY").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Academic Reports").description("Termly marks progress and academic analysis reports").scope("DEPUTY").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("Department Memos").description("Notices and memos to HODs and subject teachers").scope("DEPUTY").readOnly(false).createdBy(headUser).build(),
                HeadFolder.builder().schoolId(schoolId).name("From the Head").description("Read-only directives and circulars sent by the School Head").scope("DEPUTY").readOnly(true).createdBy(headUser).build()
        );
        headFolderRepository.saveAll(foldersToSave);
    }

    private SchoolSummaryItem buildSchoolSummary(
            School school,
            List<User> schoolUsers,
            long studentCount,
            long openTickets) {
        long headCount = 0;
        long staffCount = 0;
        long activeUsers = 0;
        User primaryHead = null;

        for (User u : schoolUsers) {
            List<String> roles = u.getRoles().stream().map(Role::getName).toList();
            if (roles.stream().anyMatch(PLATFORM_ROLES::contains)) {
                continue;
            }
            if (u.isActive()) {
                activeUsers++;
            }
            if (roles.contains("HEAD")) {
                headCount++;
                if (primaryHead == null || (!primaryHead.isActive() && u.isActive())) {
                    primaryHead = u;
                }
            }
            boolean isPortalOnly = !roles.isEmpty() && roles.stream().allMatch(PORTAL_ROLES::contains);
            if (!isPortalOnly && !roles.contains("HEAD")) {
                staffCount++;
            }
        }

        return new SchoolSummaryItem(
                school.getId(),
                school.getName(),
                school.getInitials() != null ? school.getInitials() : School.deriveInitialsFromName(school.getName()),
                school.getRegistrationNumber(),
                school.getSchoolType(),
                school.getLocation(),
                school.getLatitude(),
                school.getLongitude(),
                school.getGeofenceRadiusMeters() != null ? school.getGeofenceRadiusMeters() : School.DEFAULT_GEOFENCE_RADIUS_METERS,
                school.getPrimaryColor() != null ? school.getPrimaryColor() : School.DEFAULT_PRIMARY_COLOR,
                school.getStatus(),
                school.getMaxUsers(),
                primaryHead != null ? primaryHead.getId() : null,
                primaryHead != null ? primaryHead.getFullName() : null,
                primaryHead != null ? primaryHead.getEmail() : null,
                primaryHead != null ? primaryHead.getPhoneNumber() : null,
                headCount,
                staffCount,
                studentCount,
                activeUsers,
                schoolUsers.size(),
                openTickets,
                school.getCreatedAt() != null ? school.getCreatedAt().toString() : null
        );
    }

    private PlatformSettings getOrCreatePlatformSettings() {
        return platformSettingsRepository.findById(1L)
                .orElseGet(() -> PlatformSettings.builder()
                        .id(1L)
                        .maintenanceMode(false)
                        .maintenanceBanner("Scheduled platform maintenance is currently in progress.")
                        .build());
    }

    private Map<Long, String> loadSchoolNameMap() {
        Map<Long, String> map = new HashMap<>();
        for (School s : schoolRepository.findAll()) {
            map.put(s.getId(), s.getName());
        }
        return map;
    }

    private Long resolveRequestSchoolId(SupportRequest r) {
        if (r.getSchoolId() != null) {
            return r.getSchoolId();
        }
        if (r.getUser() != null && r.getUser().getSchoolId() != null) {
            return r.getUser().getSchoolId();
        }
        return null;
    }

    private User resolveUserByIdentifier(String identifier) {
        if (identifier == null || identifier.isBlank()) return null;
        String trimmed = identifier.trim();
        return userRepository.findByUsername(trimmed)
                .or(() -> {
                    String norm = PhoneUtils.normalize(trimmed);
                    return norm != null ? userRepository.findByPhoneNumber(norm) : Optional.empty();
                })
                .or(() -> userRepository.findByEmail(trimmed))
                .orElse(null);
    }

    private static String generateTemporaryPassword(String prefix) {
        int digits = 1000 + SECURE_RANDOM.nextInt(9000);
        return prefix + "@" + digits + "!";
    }

    private static String resolvePrimaryRoleName(List<String> roles) {
        for (String candidate : ROLE_ORDER) {
            if (roles.contains(candidate)) {
                return candidate;
            }
        }
        return roles.isEmpty() ? "TEACHER" : roles.get(0);
    }

    private static boolean containsIgnoreCase(String haystack, String needleLower) {
        return haystack != null && haystack.toLowerCase(Locale.ROOT).contains(needleLower);
    }

    private SupportRequestItem toItem(
            SupportRequest r,
            Map<Long, String> schoolNames,
            String temporaryPassword) {
        Long sid = resolveRequestSchoolId(r);
        String schoolName = null;
        if (r.getSchool() != null) {
            schoolName = r.getSchool().getName();
        } else if (sid != null) {
            schoolName = schoolNames.get(sid);
        }
        String resolvedByName = r.getResolvedBy() != null
                ? r.getResolvedBy().getFullName()
                : ("RESOLVED".equalsIgnoreCase(r.getStatus()) ? "System Administrator" : null);

        return new SupportRequestItem(
                r.getId(),
                sid,
                schoolName,
                r.getUser() != null ? r.getUser().getId() : null,
                r.getRequestType(),
                r.getRequesterIdentifier(),
                r.getRequesterName(),
                r.getCategory(),
                r.getPriority() != null ? r.getPriority() : "NORMAL",
                r.getSubject(),
                r.getDescription(),
                r.getStatus(),
                r.getResolutionNote(),
                temporaryPassword,
                resolvedByName,
                r.getResolvedAt() != null ? r.getResolvedAt().toString() : null,
                r.getCreatedAt() != null ? r.getCreatedAt().toString() : null
        );
    }

    private AdminUserItem toUserItem(User u, Map<Long, String> schoolNames) {
        List<String> roles = u.getRoles().stream().map(Role::getName).sorted().toList();
        return new AdminUserItem(
                u.getId(),
                u.getSchoolId(),
                u.getSchoolId() != null ? schoolNames.get(u.getSchoolId()) : "Platform Super Admin",
                u.getFullName(),
                u.getUsername(),
                u.getPhoneNumber(),
                u.getEmail(),
                roles,
                u.getLeadershipTitle(),
                u.isActive()
        );
    }
}
