package com.friendshiphigh.security;

import com.friendshiphigh.schools.School;
import com.friendshiphigh.users.Permission;
import com.friendshiphigh.users.Role;
import com.friendshiphigh.users.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Getter
public class CustomUserDetails implements UserDetails {

    private final Long id;
    private final Long schoolId;
    private final String schoolName;
    private final String schoolStatus;
    private final String schoolPrimaryColor;
    private final Double schoolLatitude;
    private final Double schoolLongitude;
    private final Integer geofenceRadiusMeters;
    private final String username;
    private final String email;
    private final String fullName;
    private final String leadershipTitle;
    private final String password;
    private final boolean active;
    private final boolean superAdmin;
    private final List<String> roles;
    private final List<String> permissions;
    private final List<Long> studentIds;
    private final Collection<? extends GrantedAuthority> authorities;

    public CustomUserDetails(User user) {
        this(user, null, List.of());
    }

    public CustomUserDetails(User user, School school) {
        this(user, school, List.of());
    }

    public CustomUserDetails(User user, School school, List<Long> studentIds) {
        this.id = user.getId();
        this.schoolId = user.getSchoolId();
        this.schoolName = school != null ? school.getName() : null;
        this.schoolStatus = school != null ? school.getStatus() : null;
        this.schoolPrimaryColor = (school != null && school.getPrimaryColor() != null)
                ? school.getPrimaryColor()
                : School.DEFAULT_PRIMARY_COLOR;
        this.schoolLatitude = school != null ? school.getLatitude() : null;
        this.schoolLongitude = school != null ? school.getLongitude() : null;
        this.geofenceRadiusMeters = (school != null && school.getGeofenceRadiusMeters() != null)
                ? school.getGeofenceRadiusMeters()
                : School.DEFAULT_GEOFENCE_RADIUS_METERS;
        this.username = user.getUsername();
        this.email = user.getEmail();
        this.fullName = user.getFullName();
        this.leadershipTitle = user.getLeadershipTitle();
        this.password = user.getPasswordHash();
        this.active = user.isActive();

        Set<String> roleNames = new LinkedHashSet<>();
        Set<String> permissionCodes = new LinkedHashSet<>();
        Set<GrantedAuthority> grantedAuthorities = new LinkedHashSet<>();

        for (Role role : user.getRoles()) {
            roleNames.add(role.getName());
            grantedAuthorities.add(new SimpleGrantedAuthority("ROLE_" + role.getName()));
            for (Permission permission : role.getPermissions()) {
                permissionCodes.add(permission.getCode());
                grantedAuthorities.add(new SimpleGrantedAuthority(permission.getCode()));
            }
        }

        boolean hasPlatformRole = roleNames.contains("SUPER_ADMIN")
                || (roleNames.contains("ADMIN") && user.getSchoolId() == null);
        if (hasPlatformRole && !roleNames.contains("SUPER_ADMIN")) {
            roleNames.add("SUPER_ADMIN");
            grantedAuthorities.add(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"));
        }

        this.superAdmin = hasPlatformRole;
        this.roles = List.copyOf(roleNames);
        this.permissions = List.copyOf(permissionCodes);
        this.studentIds = studentIds != null ? List.copyOf(studentIds) : List.of();
        this.authorities = Set.copyOf(grantedAuthorities);
    }

    public boolean isSchoolInactive() {
        if (superAdmin) {
            return false;
        }
        return "INACTIVE".equalsIgnoreCase(schoolStatus);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
