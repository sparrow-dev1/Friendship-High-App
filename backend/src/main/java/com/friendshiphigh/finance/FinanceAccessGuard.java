package com.friendshiphigh.finance;

import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Row-level access checks for portal users, used from {@code @PreAuthorize} SpEL as
 * {@code @financeAccessGuard.canViewStatement(#enrollmentId)}.
 * Parents may only see enrollments of children they are registered guardians of;
 * students may only see their own enrollments.
 */
@Component("financeAccessGuard")
@RequiredArgsConstructor
public class FinanceAccessGuard {

    private final EnrollmentRepository enrollmentRepository;

    @Transactional(readOnly = true)
    public boolean canViewStatement(Long enrollmentId) {
        if (enrollmentId == null) {
            return false;
        }
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails user)) {
            return false;
        }
        if (user.getRoles().contains("PARENT")
                && enrollmentRepository.isGuardianOfEnrollment(enrollmentId, user.getId())) {
            return true;
        }
        return user.getRoles().contains("STUDENT")
                && enrollmentRepository.existsByIdAndStudentUserId(enrollmentId, user.getId());
    }
}
