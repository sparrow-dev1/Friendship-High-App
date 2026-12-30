package com.friendshiphigh.notifications;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.notifications.AppNotificationService.UnreadNotificationsResponse;
import com.friendshiphigh.security.CustomUserDetails;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final AppNotificationService notificationService;

    public record PushTokenRequest(
            @NotBlank(message = "expoPushToken is required") String expoPushToken
    ) {
    }

    @GetMapping("/unread")
    public ResponseEntity<ApiResponse<UnreadNotificationsResponse>> getUnread(
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(ApiResponse.ok(
                "Unread notifications retrieved",
                notificationService.getUnread(currentUser.getId())
        ));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markRead(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        notificationService.markAsRead(id, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.ok("Notification marked as read", null));
    }

    @PostMapping("/push-token")
    public ResponseEntity<ApiResponse<Void>> registerPushToken(
            @Valid @RequestBody PushTokenRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        notificationService.registerPushToken(currentUser.getId(), request.expoPushToken());
        return ResponseEntity.ok(ApiResponse.ok("Push token registered", null));
    }
}
