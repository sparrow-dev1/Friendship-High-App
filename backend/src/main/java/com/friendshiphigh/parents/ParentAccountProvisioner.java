package com.friendshiphigh.parents;

import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.PhoneUtils;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.students.Student;
import com.friendshiphigh.students.StudentGuardian;
import com.friendshiphigh.students.StudentGuardianId;
import com.friendshiphigh.students.StudentGuardianRepository;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.RoleRepository;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.HashSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ParentAccountProvisioner {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final ParentRepository parentRepository;
    private final StudentGuardianRepository studentGuardianRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public record ProvisionedParentResult(
            Parent parent,
            User user,
            boolean newlyCreated,
            String phoneNumber,
            String activationPin
    ) {
    }

    @Transactional
    public ProvisionedParentResult linkAndProvisionParent(
            Student student,
            String firstName,
            String lastName,
            String rawPhone,
            String relationship,
            boolean primaryContact) {
        String normalizedPhone = PhoneUtils.normalize(rawPhone);
        if (normalizedPhone == null || normalizedPhone.length() < 7) {
            throw new BadRequestException("A valid Parent/Guardian phone number is required.");
        }

        Long schoolId = student.getSchoolId() != null
                ? student.getSchoolId()
                : TenantContext.resolveCurrentSchoolIdOrNull();

        String cleanFirst = (firstName != null && !firstName.isBlank()) ? firstName.trim() : "Parent";
        String cleanLast = (lastName != null && !lastName.isBlank()) ? lastName.trim() : student.getLastName();
        String fullName = (cleanFirst + " " + cleanLast).trim();

        // Find or create User scoped to this schoolId for phone login
        Optional<User> existingUserOpt = TenantContext.runBypassingTenantFilter(
                () -> userRepository.findByPhoneNumber(normalizedPhone));

        User parentUser;
        boolean createdNew = false;
        String activationPin = null;

        if (existingUserOpt.isPresent()) {
            parentUser = existingUserOpt.get();
            Role parentRole = roleRepository.findByName("PARENT")
                    .orElseThrow(() -> new ResourceNotFoundException("Role PARENT not found"));
            if (parentUser.getRoles().stream().noneMatch(r -> "PARENT".equals(r.getName()))) {
                parentUser.getRoles().add(parentRole);
                parentUser = userRepository.save(parentUser);
            }
        } else {
            Role parentRole = roleRepository.findByName("PARENT")
                    .orElseThrow(() -> new ResourceNotFoundException("Role PARENT not found"));

            String baseUsername = (cleanFirst + "." + cleanLast)
                    .toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9]+", ".")
                    .replaceAll("(^\\.|\\.$)", "");
            if (baseUsername.isBlank()) {
                baseUsername = "parent";
            }
            final String candidateBase = baseUsername;
            String username = TenantContext.runBypassingTenantFilter(() -> {
                String candidate = candidateBase;
                int suffix = 1;
                while (userRepository.existsByUsername(candidate)
                        || userRepository.existsByEmail(candidate + "@parent.fhs.ac.zw")) {
                    candidate = candidateBase + (++suffix);
                }
                return candidate;
            });

            activationPin = String.valueOf(100000 + SECURE_RANDOM.nextInt(900000));
            parentUser = userRepository.save(User.builder()
                    .schoolId(schoolId)
                    .username(username)
                    .email(username + "@parent.fhs.ac.zw")
                    .phoneNumber(normalizedPhone)
                    .passwordHash(passwordEncoder.encode(activationPin))
                    .fullName(fullName)
                    .active(true)
                    .roles(new HashSet<>(Set.of(parentRole)))
                    .build());
            createdNew = true;
        }

        final User linkedUser = parentUser;
        Parent parent = parentRepository.findByUserId(linkedUser.getId())
                .or(() -> parentRepository.findByPhonePrimary(normalizedPhone))
                .orElse(null);

        if (parent == null) {
            parent = parentRepository.save(Parent.builder()
                    .schoolId(schoolId)
                    .firstName(cleanFirst)
                    .lastName(cleanLast)
                    .phonePrimary(normalizedPhone)
                    .user(linkedUser)
                    .build());
        } else {
            if (parent.getUser() == null) {
                parent.setUser(linkedUser);
            }
            parent.setFirstName(cleanFirst);
            parent.setLastName(cleanLast);
            parent = parentRepository.save(parent);
        }

        StudentGuardianId linkId = new StudentGuardianId(student.getId(), parent.getId());
        if (!studentGuardianRepository.existsById(linkId)) {
            studentGuardianRepository.save(StudentGuardian.builder()
                    .id(linkId)
                    .student(student)
                    .parent(parent)
                    .relationship(relationship != null && !relationship.isBlank()
                            ? relationship.trim().toUpperCase(Locale.ROOT)
                            : "GUARDIAN")
                    .primaryContact(primaryContact)
                    .build());
        }

        return new ProvisionedParentResult(parent, parentUser, createdNew, normalizedPhone, activationPin);
    }
}
