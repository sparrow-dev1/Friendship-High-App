package com.friendshiphigh.security;

import com.friendshiphigh.common.PhoneUtils;
import com.friendshiphigh.schools.School;
import com.friendshiphigh.schools.SchoolRepository;
import com.friendshiphigh.tenancy.TenantContext;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;
    private final SchoolRepository schoolRepository;

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String identifier) throws UsernameNotFoundException {
        return TenantContext.runBypassingTenantFilter(() -> {
            String trimmed = identifier == null ? "" : identifier.trim();
            Optional<User> userOpt = userRepository.findByUsername(trimmed);
            if (userOpt.isEmpty()) {
                String normalizedPhone = PhoneUtils.normalize(trimmed);
                if (normalizedPhone != null) {
                    userOpt = userRepository.findByPhoneNumber(normalizedPhone);
                }
            }
            if (userOpt.isEmpty() && !trimmed.isEmpty()) {
                userOpt = userRepository.findByPhoneNumber(trimmed);
            }
            User user = userOpt
                    .orElseThrow(() -> new UsernameNotFoundException("User not found: " + identifier));
            School school = user.getSchoolId() != null
                    ? schoolRepository.findById(user.getSchoolId()).orElse(null)
                    : null;
            return new CustomUserDetails(user, school);
        });
    }
}
