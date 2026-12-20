package com.friendshiphigh.head;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HeadDocumentRepository extends JpaRepository<HeadDocument, Long> {

    @EntityGraph(attributePaths = {"folder", "uploadedBy"})
    List<HeadDocument> findByFolderIdOrderByCreatedAtDesc(Long folderId);

    @EntityGraph(attributePaths = {"folder", "uploadedBy"})
    Optional<HeadDocument> findWithDetailsById(Long id);

    long countByFolderId(Long folderId);
}
