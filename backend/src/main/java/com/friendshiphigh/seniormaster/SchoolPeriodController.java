package com.friendshiphigh.seniormaster;

import com.friendshiphigh.common.ApiResponse;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.GenerateSchoolPeriodsRequest;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.SchoolPeriodResponse;
import com.friendshiphigh.seniormaster.dto.SchoolPeriodDtos.UpsertSchoolPeriodsRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/school/periods")
@RequiredArgsConstructor
public class SchoolPeriodController {

    private static final String WRITE_ROLES =
            "hasAnyRole('HEAD', 'DEPUTY', 'DEPUTY_HEAD', 'SENIOR_TEACHER', 'SENIOR_MASTER', 'SENIOR_WOMAN')";

    private final SchoolPeriodService schoolPeriodService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<SchoolPeriodResponse>>> listPeriods() {
        return ResponseEntity.ok(ApiResponse.ok(
                "School bell schedule retrieved",
                schoolPeriodService.listPeriods()
        ));
    }

    @PostMapping
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<List<SchoolPeriodResponse>>> savePeriods(
            @Valid @RequestBody UpsertSchoolPeriodsRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "School bell schedule saved",
                        schoolPeriodService.savePeriods(request)
                ));
    }

    @PostMapping("/generate")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<List<SchoolPeriodResponse>>> generateSchedule(
            @Valid @RequestBody GenerateSchoolPeriodsRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(
                        "School bell schedule generated",
                        schoolPeriodService.generateSchedule(request)
                ));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize(WRITE_ROLES)
    public ResponseEntity<ApiResponse<Void>> deletePeriod(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean force) {
        schoolPeriodService.deletePeriod(id, force);
        return ResponseEntity.ok(ApiResponse.ok("Period removed from bell schedule", null));
    }
}
