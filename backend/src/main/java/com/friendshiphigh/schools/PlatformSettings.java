package com.friendshiphigh.schools;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.Locale;

@Entity
@Table(name = "platform_settings")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformSettings {

    @Id
    @Builder.Default
    @Column(name = "id", nullable = false)
    private Long id = 1L;

    @Builder.Default
    @Column(name = "maintenance_mode", nullable = false)
    private boolean maintenanceMode = false;

    @Column(name = "maintenance_banner", length = 500)
    private String maintenanceBanner;

    @Builder.Default
    @Column(name = "default_geofence_radius_meters", nullable = false)
    private Integer defaultGeofenceRadiusMeters = School.DEFAULT_GEOFENCE_RADIUS_METERS;

    @Builder.Default
    @Column(name = "default_primary_color", nullable = false, length = 7)
    private String defaultPrimaryColor = School.DEFAULT_PRIMARY_COLOR;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        if (this.id == null) this.id = 1L;
        if (this.defaultGeofenceRadiusMeters == null || this.defaultGeofenceRadiusMeters <= 0) {
            this.defaultGeofenceRadiusMeters = School.DEFAULT_GEOFENCE_RADIUS_METERS;
        }
        if (this.defaultPrimaryColor == null || this.defaultPrimaryColor.isBlank()) {
            this.defaultPrimaryColor = School.DEFAULT_PRIMARY_COLOR;
        } else {
            this.defaultPrimaryColor = this.defaultPrimaryColor.trim().toUpperCase(Locale.ROOT);
        }
        this.updatedAt = OffsetDateTime.now();
    }
}

