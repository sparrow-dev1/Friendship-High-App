package com.friendshiphigh.auth;

import com.friendshiphigh.admin.SupportRequest;
import com.friendshiphigh.admin.SupportRequestRepository;
import com.friendshiphigh.audit.AuditService;
import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.PhoneUtils;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final SupportRequestRepository supportRequestRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public record ForgotPasswordRequest(
            @NotBlank(message = "Phone number or username is required") String usernameOrEmail,
            @Size(max = 500) String note
    ) {}

    public record ForgotPasswordResponse(
            String message,
            String resetCodePreview,
            int expiresInMinutes
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Phone number or username is required") String usernameOrEmail,
            @NotBlank(message = "Reset code is required") String resetCode,
            @NotBlank(message = "New password is required")
            @Size(min = 6, max = 100, message = "Password must be at least 6 characters") String newPassword
    ) {}

    public record AdminResetPasswordRequest(
            @NotBlank(message = "New password is required")
            @Size(min = 6, max = 100, message = "Password must be at least 6 characters") String newPassword
    ) {}

    public record SelfChangePasswordRequest(
            @NotBlank(message = "Current password is required") String currentPassword,
            @NotBlank(message = "New password is required")
            @Size(min = 8, max = 100, message = "New password must be at least 8 characters") String newPassword
    ) {}

    /**
     * Submits a password reset request to the System Administrator (ADMIN) dashboard.
     * The Admin (not the Head) verifies the request and resets the password.
     */
    @Transactional
    public ForgotPasswordResponse requestReset(ForgotPasswordRequest request) {
        String identifier = request.usernameOrEmail().trim();
        Optional<User> userOpt = findUser(identifier);

        User matchedUser = userOpt.orElse(null);
        String requesterName = matchedUser != null ? matchedUser.getFullName() : "Unmatched Account";
        String description = (request.note() != null && !request.note().isBlank())
                ? request.note().trim()
                : "Staff requested a password reset from the Sign In screen.";

        SupportRequest ticket = supportRequestRepository.save(SupportRequest.builder()
                .schoolId(matchedUser != null ? matchedUser.getSchoolId() : null)
                .user(matchedUser)
                .requestType("PASSWORD_RESET")
                .requesterIdentifier(identifier)
                .requesterName(requesterName)
                .category("PASSWORD_RESET")
                .priority("HIGH")
                .subject("Password Reset Request — " + (matchedUser != null ? matchedUser.getFullName() : identifier))
                .description(description)
                .status("OPEN")
                .build());

        auditService.log("AUTH_PASSWORD_RESET_REQUESTED", "support_requests", ticket.getId().toString(),
                Map.of("identifier", identifier, "matchedUserId", matchedUser != null ? matchedUser.getId() : 0L));

        return new ForgotPasswordResponse(
                "Your password reset request has been sent to the System Administrator. They will reset your password and share your new temporary password.",
                null,
                0
        );
    }

    @Transactional
    public void confirmReset(ResetPasswordRequest request) {
        User user = findUser(request.usernameOrEmail().trim())
                .orElseThrow(() -> new BadRequestException("Invalid phone number/username or reset code."));

        PasswordResetToken token = tokenRepository
                .findTopByUserIdAndResetCodeAndUsedFalseOrderByCreatedAtDesc(
                        user.getId(), request.resetCode().trim())
                .orElseThrow(() -> new BadRequestException("Invalid or already used reset code."));

        if (token.getExpiresAt().isBefore(OffsetDateTime.now())) {
            throw new BadRequestException("Reset code has expired. Please request a new one.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword().trim()));
        userRepository.save(user);

        token.setUsed(true);
        tokenRepository.save(token);

        auditService.log("AUTH_PASSWORD_RESET_COMPLETED", "users", user.getId().toString(),
                Map.of("username", user.getUsername()));
    }

    @Transactional
    public String adminResetPassword(Long targetUserId, String newPassword, Long actorUserId) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Staff user not found: " + targetUserId));
        target.setPasswordHash(passwordEncoder.encode(newPassword.trim()));
        userRepository.save(target);

        auditService.log("ADMIN_STAFF_PASSWORD_RESET", "users", target.getId().toString(),
                Map.of("targetUsername", target.getUsername(), "actorUserId", actorUserId != null ? actorUserId : 0L));

        return "Password updated for " + target.getFullName() + " (" + target.getUsername() + ").";
    }

    @Transactional
    public String changeOwnPassword(Long userId, SelfChangePasswordRequest request) {
        return com.friendshiphigh.tenancy.TenantContext.runBypassingTenantFilter(() -> {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
            if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
                throw new BadRequestException("Current password is incorrect.");
            }
            user.setPasswordHash(passwordEncoder.encode(request.newPassword().trim()));
            userRepository.save(user);

            auditService.log("USER_OWN_PASSWORD_CHANGED", "users", user.getId().toString(),
                    Map.of("username", user.getUsername()));

            return "Password updated successfully.";
        });
    }

    private Optional<User> findUser(String identifier) {
        Optional<User> byUsername = userRepository.findByUsername(identifier);
        if (byUsername.isPresent()) return byUsername;
        String normalizedPhone = PhoneUtils.normalize(identifier);
        if (normalizedPhone != null) {
            Optional<User> byPhone = userRepository.findByPhoneNumber(normalizedPhone);
            if (byPhone.isPresent()) return byPhone;
        }
        Optional<User> byRawPhone = userRepository.findByPhoneNumber(identifier);
        if (byRawPhone.isPresent()) return byRawPhone;
        return userRepository.findByEmail(identifier);
    }
}
