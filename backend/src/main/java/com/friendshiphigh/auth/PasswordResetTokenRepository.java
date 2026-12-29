package com.friendshiphigh.auth;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {
    Optional<PasswordResetToken> findTopByUserIdAndResetCodeAndUsedFalseOrderByCreatedAtDesc(
            Long userId, String resetCode);
}
