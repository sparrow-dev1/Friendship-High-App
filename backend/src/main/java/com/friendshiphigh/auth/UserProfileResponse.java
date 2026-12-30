package com.friendshiphigh.auth;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserProfileResponse {

    private Long id;
    private String username;
    private String email;
    private String fullName;
    private String leadershipTitle;
    private List<String> roles;
    private List<String> permissions;
    private Long schoolId;
    private String schoolName;
    private String schoolPrimaryColor;
    private Double schoolLatitude;
    private Double schoolLongitude;
    private Integer geofenceRadiusMeters;
    private List<Long> studentIds;
}
