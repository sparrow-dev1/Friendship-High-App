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
public class LoginResponse {

    private String token;
    private String username;
    private String fullName;
    private String leadershipTitle;
    private List<String> roles;
    private Long schoolId;
    private String schoolName;
    private String schoolPrimaryColor;
    private Double schoolLatitude;
    private Double schoolLongitude;
    private Integer geofenceRadiusMeters;
    private List<Long> studentIds;
}
