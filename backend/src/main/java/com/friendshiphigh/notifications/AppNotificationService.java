package com.friendshiphigh.notifications;

import com.friendshiphigh.common.BadRequestException;
import com.friendshiphigh.common.ResourceNotFoundException;
import com.friendshiphigh.users.User;
import com.friendshiphigh.users.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AppNotificationService {

    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("d MMM HH:mm");

    private final AppNotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final PushNotificationService pushNotificationService;

    public record NotificationItem(
            Long id,
            String title,
            String message,
            String type,
            String senderName,
            String createdAt
    ) {
    }

    public record UnreadNotificationsResponse(
            long unreadCount,
            List<NotificationItem> notifications
    ) {
    }

    @Transactional
    public AppNotification createAndSend(
            Long schoolId,
            User recipient,
            User sender,
            String title,
            String message,
            String type) {
        if (recipient == null) {
            return null;
        }
        String resolvedType = (type != null && !type.isBlank()) ? type : "REMINDER";
        AppNotification saved = notificationRepository.save(AppNotification.builder()
                .schoolId(schoolId != null ? schoolId : recipient.getSchoolId())
                .recipient(recipient)
                .sender(sender)
                .title(title)
                .message(message)
                .type(resolvedType)
                .read(false)
                .build());

        pushNotificationService.sendPush(
                recipient.getExpoPushToken(),
                title,
                message,
                Map.of("notificationId", saved.getId(), "type", resolvedType)
        );
        return saved;
    }

    @Transactional(readOnly = true)
    public UnreadNotificationsResponse getUnread(Long userId) {
        List<AppNotification> list = notificationRepository.findByRecipientIdAndReadFalseOrderByCreatedAtDesc(userId);
        List<NotificationItem> items = list.stream()
                .map(n -> new NotificationItem(
                        n.getId(),
                        n.getTitle(),
                        n.getMessage(),
                        n.getType(),
                        n.getSender() != null ? n.getSender().getFullName() : "School System",
                        n.getCreatedAt() != null ? n.getCreatedAt().format(TS_FMT) : "Just now"
                ))
                .toList();
        return new UnreadNotificationsResponse(items.size(), items);
    }

    @Transactional
    public void markAsRead(Long notificationId, Long userId) {
        AppNotification notification = notificationRepository.findByIdAndRecipientId(notificationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found: " + notificationId));
        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(OffsetDateTime.now());
            notificationRepository.save(notification);
        }
    }

    @Transactional
    public void registerPushToken(Long userId, String token) {
        if (token == null || token.isBlank()) {
            throw new BadRequestException("expoPushToken is required");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        user.setExpoPushToken(token.trim());
        userRepository.save(user);
    }
}
