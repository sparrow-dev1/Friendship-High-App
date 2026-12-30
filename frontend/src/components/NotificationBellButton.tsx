import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { notificationsApi } from '../api/endpoints';
import { AppNotificationItem } from '../api/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface NotificationBellButtonProps {
  /** Optional extra count (e.g. legacy dashboard alerts) when backend unread list is empty. */
  fallbackCount?: number;
}

export function NotificationBellButton({ fallbackCount = 0 }: NotificationBellButtonProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotificationItem[]>([]);
  const [selected, setSelected] = useState<AppNotificationItem | null>(null);
  const [loading, setLoading] = useState(false);

  const loadUnread = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationsApi.getUnread();
      setItems(res.notifications ?? []);
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnread();
  }, [loadUnread]);

  const unreadCount = items.length > 0 ? items.length : fallbackCount;

  const handleOpenBell = () => {
    setSelected(null);
    setOpen(true);
    void loadUnread();
  };

  const handleViewNotification = async (item: AppNotificationItem) => {
    setSelected(item);
    // Remove immediately from unread list & badge, and persist read state on backend
    setItems((prev) => prev.filter((n) => n.id !== item.id));
    try {
      await notificationsApi.markAsRead(item.id);
    } catch {
      // Ignore network hiccup; item was already dismissed locally for this session
    }
  };

  return (
    <>
      <Pressable
        onPress={handleOpenBell}
        accessibilityLabel="Notifications"
        style={[
          styles.bellButton,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Ionicons name="notifications-outline" size={20} color={colors.textPrimary} />
        {unreadCount > 0 ? (
          <View style={[styles.badge, { backgroundColor: colors.primaryColor }]}>
            <Text style={styles.badgeText}>
              {unreadCount > 99 ? '99+' : String(unreadCount)}
            </Text>
          </View>
        ) : null}
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary, flex: 1 }]}>
                {selected ? selected.title : `Notifications (${items.length})`}
              </Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {selected ? (
              <View style={{ gap: SPACING.sm }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryColor, fontWeight: '700' }]}>
                  From: {selected.senderName} · {selected.createdAt}
                </Text>
                <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary, lineHeight: 21 }]}>
                  {selected.message}
                </Text>
                <Pressable
                  onPress={() => setSelected(null)}
                  style={[
                    styles.backBtn,
                    { borderColor: colors.border, backgroundColor: colors.background },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                    Back to Unread ({items.length})
                  </Text>
                </Pressable>
              </View>
            ) : loading && items.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Checking notifications...
              </Text>
            ) : items.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                You&apos;re all caught up — no unread notifications.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
                {items.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => void handleViewNotification(item)}
                    style={({ pressed }) => [
                      styles.notifRow,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text
                        style={[
                          TYPOGRAPHY.body,
                          { color: colors.textPrimary, fontWeight: '700', flex: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {item.createdAt}
                      </Text>
                    </View>
                    <Text
                      style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      numberOfLines={2}
                    >
                      {item.senderName}: {item.message}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  notifRow: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  backBtn: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
});
