package com.friendshiphigh.schools;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.Locale;

@Entity
@Table(name = "schools")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class School {

    public static final String DEFAULT_PRIMARY_COLOR = "#DC2626";
    public static final int DEFAULT_GEOFENCE_RADIUS_METERS = 150;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Long id;

    @Column(name = "name", nullable = false, length = 180)
    private String name;

    @Column(name = "initials", nullable = false, length = 10)
    private String initials;

    @Column(name = "registration_number", unique = true, length = 60)
    private String registrationNumber;

    @Builder.Default
    @Column(name = "school_type", nullable = false, length = 30)
    private String schoolType = "HIGH_SCHOOL";

    @Column(name = "location", length = 255)
    private String location;

    @Column(name = "latitude")
    private Double latitude;

    @Column(name = "longitude")
    private Double longitude;

    @Builder.Default
    @Column(name = "geofence_radius_meters", nullable = false)
    private Integer geofenceRadiusMeters = DEFAULT_GEOFENCE_RADIUS_METERS;

    @Builder.Default
    @Column(name = "primary_color", nullable = false, length = 7)
    private String primaryColor = DEFAULT_PRIMARY_COLOR;

    @Builder.Default
    @Column(name = "status", nullable = false, length = 20)
    private String status = "ACTIVE";

    @Column(name = "max_users")
    private Integer maxUsers;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        OffsetDateTime now = OffsetDateTime.now();
        if (this.createdAt == null) this.createdAt = now;
        if (this.updatedAt == null) this.updatedAt = now;
        if (this.schoolType == null) this.schoolType = "HIGH_SCHOOL";
        if (this.status == null) this.status = "ACTIVE";
        normalizeThemeAndGeofence();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
        normalizeThemeAndGeofence();
    }

    private void normalizeThemeAndGeofence() {
        if (this.initials == null || this.initials.isBlank()) {
            this.initials = deriveInitialsFromName(this.name);
        } else {
            String cleaned = this.initials.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
            if (cleaned.length() < 2) {
                cleaned = deriveInitialsFromName(this.name);
            } else if (cleaned.length() > 10) {
                cleaned = cleaned.substring(0, 10);
            }
            this.initials = cleaned;
        }
        if (this.geofenceRadiusMeters == null || this.geofenceRadiusMeters <= 0) {
            this.geofenceRadiusMeters = DEFAULT_GEOFENCE_RADIUS_METERS;
        }
        if (this.primaryColor == null || !this.primaryColor.trim().matches("^#[0-9A-Fa-f]{6}$")) {
            this.primaryColor = DEFAULT_PRIMARY_COLOR;
        } else {
            this.primaryColor = this.primaryColor.trim().toUpperCase(Locale.ROOT);
        }
    }

    public static String deriveInitialsFromName(String schoolName) {
        if (schoolName == null || schoolName.isBlank()) {
            return "SCH";
        }
        StringBuilder sb = new StringBuilder();
        for (String part : schoolName.trim().split("\\s+")) {
            String alphaNum = part.replaceAll("[^A-Za-z0-9]", "");
            if (!alphaNum.isEmpty()) {
                sb.append(Character.toUpperCase(alphaNum.charAt(0)));
            }
        }
        String res = sb.toString();
        if (res.length() < 2) {
            String cleaned = schoolName.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
            res = cleaned.length() >= 3 ? cleaned.substring(0, 3) : (cleaned + "HS").substring(0, 2);
        }
        return res.length() > 10 ? res.substring(0, 10) : res;
    }
}
