package com.friendshiphigh.auth;

import com.friendshiphigh.auth.PasswordResetService.ForgotPasswordRequest;
import com.friendshiphigh.auth.PasswordResetService.ForgotPasswordResponse;
import com.friendshiphigh.auth.PasswordResetService.ResetPasswordRequest;
import com.friendshiphigh.auth.PasswordResetService.SelfChangePasswordRequest;
import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.security.CustomUserDetails;
import com.friendshiphigh.security.JwtAuthenticationFilter;
import com.friendshiphigh.security.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final PasswordResetService passwordResetService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(@Valid @RequestBody LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword())
        );

        CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
        if (userDetails.isSchoolInactive()) {
            return ResponseEntity
                    .status(HttpStatus.FORBIDDEN)
                    .body(ApiResponse.error(JwtAuthenticationFilter.INACTIVE_SCHOOL_MESSAGE));
        }

        String token = jwtService.generateToken(userDetails);

        LoginResponse response = LoginResponse.builder()
                .token(token)
                .username(userDetails.getUsername())
                .fullName(userDetails.getFullName())
                .leadershipTitle(userDetails.getLeadershipTitle())
                .roles(userDetails.getRoles())
                .schoolId(userDetails.getSchoolId())
                .schoolName(userDetails.getSchoolName())
                .schoolPrimaryColor(userDetails.isSuperAdmin() ? "#DC2626" : userDetails.getSchoolPrimaryColor())
                .schoolLatitude(userDetails.getSchoolLatitude())
                .schoolLongitude(userDetails.getSchoolLongitude())
                .geofenceRadiusMeters(userDetails.getGeofenceRadiusMeters())
                .studentIds(userDetails.getStudentIds())
                .build();

        return ResponseEntity.ok(ApiResponse.ok("Login successful", response));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserProfileResponse>> me(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        UserProfileResponse profile = UserProfileResponse.builder()
                .id(currentUser.getId())
                .username(currentUser.getUsername())
                .email(currentUser.getEmail())
                .fullName(currentUser.getFullName())
                .leadershipTitle(currentUser.getLeadershipTitle())
                .roles(currentUser.getRoles())
                .permissions(currentUser.getPermissions())
                .schoolId(currentUser.getSchoolId())
                .schoolName(currentUser.getSchoolName())
                .schoolPrimaryColor(currentUser.isSuperAdmin() ? "#DC2626" : currentUser.getSchoolPrimaryColor())
                .schoolLatitude(currentUser.getSchoolLatitude())
                .schoolLongitude(currentUser.getSchoolLongitude())
                .geofenceRadiusMeters(currentUser.getGeofenceRadiusMeters())
                .studentIds(currentUser.getStudentIds())
                .build();

        return ResponseEntity.ok(ApiResponse.ok("User profile retrieved", profile));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<ForgotPasswordResponse>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Password reset request processed",
                passwordResetService.requestReset(request)
        ));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Void>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.confirmReset(request);
        return ResponseEntity.ok(ApiResponse.ok("Password has been reset. You can now sign in.", null));
    }

    @PostMapping("/change-password")
    public ResponseEntity<ApiResponse<String>> changeOwnPassword(
            @Valid @RequestBody SelfChangePasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        String msg = passwordResetService.changeOwnPassword(currentUser.getId(), request);
        return ResponseEntity.ok(ApiResponse.ok(msg, msg));
    }
}
