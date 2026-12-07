package org.learn.testRepositoryService.service;

import lombok.RequiredArgsConstructor;
import org.learn.enums.ErrorCode;
import org.learn.enums.ProjectRole;
import org.learn.enums.ProjectStatus;
import org.learn.enums.UserRole;
import org.learn.exception.ConflictException;
import org.learn.exception.ForbiddenException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.security.CurrentUser;
import org.learn.security.CurrentUserHolder;
import org.learn.testRepositoryService.domain.ProjectMemberId;
import org.learn.testRepositoryService.entity.Project;
import org.learn.testRepositoryService.entity.ProjectMember;
import org.learn.testRepositoryService.repository.ProjectMemberRepository;
import org.learn.testRepositoryService.repository.ProjectRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

/**
 * Единственное место в repository-service, где живут правила доступа к проекту.
 *
 * <p>Правила (см. план волны 5 §1.2):
 * <ul>
 *   <li>member — owner или строка в {@code project_members};</li>
 *   <li>manager — owner или {@code ProjectRole.MANAGER};</li>
 *   <li>repository write (наборы/кейсы), runs/results — owner, MANAGER или TESTER;</li>
 *   <li>bugs write — любой участник;</li>
 *   <li>всё write требует {@code ProjectStatus.ACTIVE}.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProjectAccessService {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository memberRepository;

    /** Проект или 404. */
    public Project requireProject(UUID projectId) {
        return projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + projectId));
    }

    /** Членство в проекте (owner или участник). Иначе 403. */
    public void requireMember(UUID projectId) {
        CurrentUser user = CurrentUserHolder.require();
        Project project = requireProject(projectId);
        if (!isMember(project, user.id())) {
            throw new ForbiddenException("Access to project denied");
        }
    }

    /** Управление проектом и участниками: owner или MANAGER. */
    public void requireManager(UUID projectId) {
        CurrentUser user = CurrentUserHolder.require();
        Project project = requireProject(projectId);
        if (!isManager(project, user.id())) {
            throw new ForbiddenException("Project management denied");
        }
    }

    /** Запись в репозиторий проекта (наборы, кейсы): ACTIVE + owner/MANAGER/TESTER. */
    public void requireRepositoryWrite(UUID projectId) {
        requireActiveWrite(projectId, true);
    }

    /** Запись доменных данных проекта (баги): ACTIVE + любой участник. */
    public void requireWrite(UUID projectId) {
        requireActiveWrite(projectId, false);
    }

    /** Глобальный ADMIN (управление пользователями). */
    public void requireAdmin() {
        CurrentUser user = CurrentUserHolder.require();
        if (user.role() != UserRole.ADMIN) {
            throw new ForbiddenException("Administrator role required");
        }
    }

    /** Достаточно ли прав на запись в проект без выброса исключения. */
    public boolean canWrite(UUID projectId) {
        CurrentUser user = CurrentUserHolder.get();
        if (user == null) {
            return false;
        }
        return projectRepository.findById(projectId)
                .map(p -> p.getStatus() == ProjectStatus.ACTIVE && isMember(p, user.id()))
                .orElse(false);
    }

    /** Участник ли пользователь (owner или строка в participants). */
    public boolean isMember(Project project, UUID userId) {
        return project.getOwnerId().equals(userId)
                || memberRepository.existsByProjectIdAndUserId(project.getId(), userId);
    }

    public Optional<ProjectMember> findMembership(UUID projectId, UUID userId) {
        return memberRepository.findById(new ProjectMemberId(projectId, userId));
    }

    public boolean isManager(Project project, UUID userId) {
        if (project.getOwnerId().equals(userId)) {
            return true;
        }
        return findMembership(project.getId(), userId)
                .map(m -> m.getRoleInProject() == ProjectRole.MANAGER)
                .orElse(false);
    }

    private void requireActiveWrite(UUID projectId, boolean managerOrTesterOnly) {
        CurrentUser user = CurrentUserHolder.require();
        Project project = requireProject(projectId);
        if (!isMember(project, user.id())) {
            throw new ForbiddenException("Access to project denied");
        }
        if (project.getStatus() != ProjectStatus.ACTIVE) {
            throw new ConflictException(
                    ErrorCode.PROJECT_ARCHIVED, "Project is archived: " + projectId);
        }
        if (managerOrTesterOnly && !isManagerOrTester(project, user.id())) {
            throw new ForbiddenException("Insufficient project role");
        }
    }

    private boolean isManagerOrTester(Project project, UUID userId) {
        if (project.getOwnerId().equals(userId)) {
            return true;
        }
        return findMembership(project.getId(), userId)
                .map(m -> m.getRoleInProject() == ProjectRole.MANAGER
                        || m.getRoleInProject() == ProjectRole.TESTER)
                .orElse(false);
    }
}
