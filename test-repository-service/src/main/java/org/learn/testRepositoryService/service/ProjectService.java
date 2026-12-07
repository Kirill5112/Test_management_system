package org.learn.testRepositoryService.service;

import lombok.RequiredArgsConstructor;
import org.learn.dto.PageResponse;
import org.learn.enums.ErrorCode;
import org.learn.enums.ProjectRole;
import org.learn.enums.ProjectStatus;
import org.learn.exception.ConflictException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.security.CurrentUserHolder;
import org.learn.testRepositoryService.domain.ProjectMemberId;
import org.learn.testRepositoryService.entity.Project;
import org.learn.testRepositoryService.entity.ProjectMember;
import org.learn.testRepositoryService.mapper.ProjectMapper;
import org.learn.testRepositoryService.dto.project.ProjectCreateRequest;
import org.learn.testRepositoryService.dto.project.ProjectResponse;
import org.learn.testRepositoryService.dto.project.ProjectUpdateRequest;
import org.learn.testRepositoryService.repository.ProjectMemberRepository;
import org.learn.testRepositoryService.repository.ProjectRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;
    private final ProjectMapper projectMapper;

    @Transactional(readOnly = true)
    public PageResponse<ProjectResponse> findAll(ProjectStatus status, Pageable pageable) {
        UUID userId = CurrentUserHolder.require().id();
        Page<Project> page = (status == null)
                ? projectRepository.findAccessible(userId, pageable)
                : projectRepository.findAccessibleByStatus(userId, status, pageable);
        return PageResponse.of(page.map(projectMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public ProjectResponse findById(UUID id) {
        return projectRepository.findById(id)
                .map(projectMapper::toResponse)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + id));
    }

    @Transactional(readOnly = true)
    public ProjectResponse findByKey(String key) {
        return projectRepository.findByKey(key)
                .map(projectMapper::toResponse)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + key));
    }

    /**
     * Создаёт проект; owner = текущий пользователь (из {@code X-User-Id}).
     * Owner сразу добавляется в участники с ролью MANAGER — без этого он
     * не смог бы управлять проектом и быть assignee багов (Б-5).
     */
    public ProjectResponse create(ProjectCreateRequest request) {
        if (projectRepository.existsByKey(request.key())) {
            throw new ConflictException(ErrorCode.PROJECT_KEY_EXISTS, "Project key already exists: " + request.key());
        }

        UUID ownerId = CurrentUserHolder.require().id();

        Project project = projectMapper.toEntity(request);
        project.setOwnerId(ownerId);
        project.setStatus(ProjectStatus.ACTIVE);
        Project saved = projectRepository.save(project);

        ProjectMember ownerMembership = ProjectMember.builder()
                .id(new ProjectMemberId(saved.getId(), ownerId))
                .roleInProject(ProjectRole.MANAGER)
                .build();
        memberRepository.save(ownerMembership);

        return projectMapper.toResponse(saved);
    }

    public ProjectResponse update(UUID id, ProjectUpdateRequest request) {
        Project project = projectRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + id));
        projectMapper.updateEntity(request, project);
        // JPA flush в конце транзакции, но обновим @UpdateTimestamp вручную для читаемости ответа:
        return projectMapper.toResponse(projectRepository.save(project));
    }

    public void delete(UUID id) {
        if (!projectRepository.existsById(id)) {
            throw new ResourceNotFoundException(ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + id);
        }
        projectRepository.deleteById(id);
    }
}
