package com.friendshiphigh.marks;

import com.friendshiphigh.academics.EnrollmentRepository;
import com.friendshiphigh.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Row-level access checks for portal users (PARENT / STUDENT) viewing academic records
 * such as attendance summaries and published term report cards.
 */
@Component("marksAccessGuard")
@RequiredArgsConstructor
public class MarksAccessGuard {

    private final EnrollmentRepository enrollmentRepository;

    @Transactional(readOnly = true)
    public boolean canViewEnrollment(Long enrollmentId) {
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
