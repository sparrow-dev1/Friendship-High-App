package com.friendshiphigh.head;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HeadFolderRepository extends JpaRepository<HeadFolder, Long> {

    List<HeadFolder> findAllByOrderByNameAsc();

    List<HeadFolder> findByScopeOrderByNameAsc(String scope);

    Optional<HeadFolder> findByNameIgnoreCase(String name);

    Optional<HeadFolder> findByNameIgnoreCaseAndScope(String name, String scope);

    boolean existsByNameIgnoreCase(String name);
}
