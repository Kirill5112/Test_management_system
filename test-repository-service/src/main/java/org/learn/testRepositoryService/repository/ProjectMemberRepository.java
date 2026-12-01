package org.learn.testRepositoryService.repository;

import org.learn.testRepositoryService.entity.ProjectMember;
import org.learn.testRepositoryService.domain.ProjectMemberId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.UUID;

public interface ProjectMemberRepository
        extends JpaRepository<ProjectMember, ProjectMemberId> {

    @Query("select count(pm) > 0 from ProjectMember pm where pm.id.projectId = :projectId and pm.id.userId = :userId")
    boolean existsByProjectIdAndUserId(UUID projectId, UUID userId);

    @Query("select count(pm) > 0 from ProjectMember pm where pm.id.projectId = :projectId")
    boolean existsByProjectId(UUID projectId);

    Page<ProjectMember> findAllByIdProjectId(UUID projectId, Pageable pageable);

    Page<ProjectMember> findAllByIdUserId(UUID userId, Pageable pageable);

    Page<ProjectMember> findAllByIdProjectIdAndIdUserId(UUID projectId, UUID userId, Pageable pageable);
}
