import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { headApi } from '../../api/endpoints';
import { AttendancePersonItem } from '../../api/types';
import { ErrorBanner } from '../../components/ErrorBanner';
import { SkeletonCard } from '../../components/SkeletonCard';
import { useApi } from '../../hooks/useApi';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface AttendanceTodayScreenProps {
  onBack: () => void;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function AttendanceTodayScreen({ onBack }: AttendanceTodayScreenProps) {
  const { colors } = useTheme();
  const { data, loading, refreshing, error, refresh } = useApi(
    () => headApi.getAttendanceToday(),
    []
  );

  const [checkingGps, setCheckingGps] = useState(false);
  const [geofenceStatus, setGeofenceStatus] = useState<{
    inside: boolean;
    message: string;
  } | null>(null);

  const handleVerifyGpsGeofence = async () => {
    if (!data) return;
    setCheckingGps(true);
    setGeofenceStatus(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setGeofenceStatus({
          inside: false,
          message:
            'Location permission denied. Staff self-check-in requires GPS verification inside the school geofence.',
        });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const dist = Math.round(
        haversineMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          data.schoolLatitude,
          data.schoolLongitude
        )
      );
      if (dist <= data.geofenceRadiusMeters) {
        setGeofenceStatus({
          inside: true,
          message: `Verified on campus (${dist}m from school center, within ${data.geofenceRadiusMeters}m geofence). Self-check-in permitted.`,
        });
      } else {
        setGeofenceStatus({
          inside: false,
          message: `Outside school geofence (${dist}m away; max ${data.geofenceRadiusMeters}m). Staff cannot mark themselves present away from school.`,
        });
      }
    } catch (err) {
      setGeofenceStatus({
        inside: false,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to read GPS coordinates for geofence check.',
      });
    } finally {
      setCheckingGps(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.inner}>
        <Pressable onPress={onBack} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color={colors.activeTab} />
          <Text style={[TYPOGRAPHY.caption, { color: colors.activeTab }]}>Back to Home</Text>
        </Pressable>

        <View style={styles.headerBlock}>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.textPrimary }]}>Attendance Today</Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            {data ? data.date : 'Daily student registers and staff clock-ins'}
          </Text>
        </View>

        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

        {loading && !data ? (
          <SkeletonCard height={140} />
        ) : data ? (
          <>
            {/* Top Summary Row */}
            <View style={styles.row}>
              <View
                style={[
                  styles.summaryBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>STUDENTS</Text>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {data.studentSummary.present} Present · {data.studentSummary.absent} Absent
                </Text>
              </View>
              <View
                style={[
                  styles.summaryBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>STAFF</Text>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  {data.staffSummary.present} Present · {data.staffSummary.absent} Absent
                </Text>
              </View>
            </View>

            {/* Staff Attendance Geofence Rule */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                  Staff Check-In Rule
                </Text>
                <Ionicons name="location-outline" size={18} color={colors.activeTab} />
              </View>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                Staff attendance is recorded via Biometric Reader OR phone GPS self-check-in ONLY
                when device coordinates are within the {data.geofenceRadiusMeters}m school geofence.
              </Text>
              <Pressable
                disabled={checkingGps}
                onPress={() => void handleVerifyGpsGeofence()}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.primaryButtonBg,
                    opacity: checkingGps ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: colors.primaryButtonText }]}>
                  {checkingGps ? 'Checking GPS Geofence...' : 'Verify Current GPS Geofence'}
                </Text>
              </Pressable>

              {geofenceStatus ? (
                <View
                  style={[
                    styles.statusBanner,
                    {
                      backgroundColor: geofenceStatus.inside
                        ? colors.successBg
                        : colors.warningBg,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      {
                        color: geofenceStatus.inside
                          ? colors.successText
                          : colors.warningText,
                      },
                    ]}
                  >
                    {geofenceStatus.message}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Staff Present & Absent */}
            <AttendanceListCard
              title={`Present Staff (${data.presentStaff.length})`}
              items={data.presentStaff}
              emptyText="No staff clocked in yet."
            />
            <AttendanceListCard
              title={`Absent Staff (${data.absentStaff.length})`}
              items={data.absentStaff}
              emptyText="All active staff are present today."
            />

            {/* Students Present & Absent */}
            <AttendanceListCard
              title={`Absent Students (${data.absentStudents.length})`}
              items={data.absentStudents}
              emptyText="No absent students recorded today."
            />
            <AttendanceListCard
              title={`Present Students (${data.presentStudents.length})`}
              items={data.presentStudents.slice(0, 20)}
              emptyText="No student register entries recorded yet."
            />

            {/* Recent Actions Feed */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>
                Recent Actions
              </Text>
              {data.recentActions.length === 0 ? (
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  No recent clock-ins or register submissions today.
                </Text>
              ) : (
                data.recentActions.map((act) => (
                  <View
                    key={act.id}
                    style={[styles.feedRow, { borderTopColor: colors.border }]}
                  >
                    <View style={styles.flex}>
                      <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                        {act.actorName}
                      </Text>
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                        {act.actionText}
                      </Text>
                    </View>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      {act.timestamp}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function AttendanceListCard({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: AttendancePersonItem[];
  emptyText: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[TYPOGRAPHY.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
      {items.length === 0 ? (
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{emptyText}</Text>
      ) : (
        items.map((person) => (
          <View
            key={`${person.code}-${person.id}`}
            style={[styles.feedRow, { borderTopColor: colors.border }]}
          >
            <View style={styles.flex}>
              <Text style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}>
                {person.fullName}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {person.code} · {person.subtitle} · {person.checkInMethod}
              </Text>
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {person.checkInTime}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 680,
    gap: SPACING.md,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  headerBlock: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  summaryBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  primaryBtn: {
    paddingVertical: SPACING.sm + 4,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  statusBanner: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
  },
});
