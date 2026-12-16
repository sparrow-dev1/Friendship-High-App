package com.friendshiphigh.academics;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "classes")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class SchoolClass {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "form_level", nullable = false)
    private Integer formLevel;

    @Column(name = "stream_name", nullable = false, length = 50)
    private String streamName;

    @EqualsAndHashCode.Include
    @Column(name = "display_name", nullable = false, unique = true, length = 100)
    private String displayName;

    @Builder.Default
    @Column(name = "capacity", nullable = false)
    private Integer capacity = 40;

    @Builder.Default
    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
