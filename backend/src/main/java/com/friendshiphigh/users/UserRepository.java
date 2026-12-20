package com.friendshiphigh.users;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    Optional<User> findByUsername(String username);

    @EntityGraph(attributePaths = {"roles"})
    Optional<User> findWithRolesById(Long id);

    @EntityGraph(attributePaths = {"roles"})
    List<User> findAllByOrderByFullNameAsc();

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);
}
