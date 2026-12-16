package com.friendshiphigh.students;

import com.friendshiphigh.parents.Parent;
import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "student_guardians")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(onlyExplicitlyIncluded = true)
public class StudentGuardian {

    @EmbeddedId
    @EqualsAndHashCode.Include
    private StudentGuardianId id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("studentId")
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId("parentId")
    @JoinColumn(name = "parent_id", nullable = false)
    private Parent parent;

    @Column(name = "relationship", nullable = false, length = 30)
    private String relationship;

    @Builder.Default
    @Column(name = "is_primary_contact", nullable = false)
    private boolean primaryContact = false;
}
