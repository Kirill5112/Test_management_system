package org.learn.testRepositoryService.repository;

import org.learn.enums.ProjectStatus;
import org.learn.testRepositoryService.entity.Project;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

    boolean existsByKey(String key);

    Optional<Project> findByKey(String key);

    Page<Project> findByStatus(ProjectStatus status, Pageable pageable);

    /**
     * Проекты, доступные пользователю: он owner или участник.
     * Два метода вместо `:status is null` — Hibernate 6 капризен к null-параметрам enum.
     */
    @Query("""
            select p from Project p
            where p.ownerId = :userId
               or exists (select 1 from ProjectMember pm
                          where pm.id.projectId = p.id and pm.id.userId = :userId)
            """)
    Page<Project> findAccessible(UUID userId, Pageable pageable);

    @Query("""
            select p from Project p
            where p.status = :status
              and (p.ownerId = :userId
                   or exists (select 1 from ProjectMember pm
                              where pm.id.projectId = p.id and pm.id.userId = :userId))
            """)
    Page<Project> findAccessibleByStatus(UUID userId, ProjectStatus status, Pageable pageable);
}
