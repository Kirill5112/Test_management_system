package org.learn.testExecutionService.service;

import feign.FeignException;
import lombok.RequiredArgsConstructor;
import org.learn.enums.ErrorCode;
import org.learn.enums.ProjectRole;
import org.learn.enums.ProjectStatus;
import org.learn.exception.ConflictException;
import org.learn.exception.ForbiddenException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.exception.ServiceUnavailableException;
import org.learn.security.CurrentUserHolder;
import org.learn.testExecutionService.client.ProjectClient;
import org.learn.testExecutionService.client.ProjectMemberClient;
import org.learn.testExecutionService.client.ProjectMemberDto;
import org.learn.testExecutionService.client.ProjectSummary;
import org.springframework.stereotype.Service;

import java.util.UUID;

/**
 * Проверки доступа к проектным сущностям execution-сервиса.
 *
 * <p>Источник прав — repository-service: проект и членство запрашиваются по
 * Feign с identity текущего пользователя (см. {@code FeignConfig}).
 * Матрица прав — план волны 5 §1.2:
 * <ul>
 *   <li>member — owner или участник проекта (видит всё);</li>
 *   <li>run manager — owner, MANAGER или TESTER (прогоны и результаты);</li>
 *   <li>manager — owner или MANAGER (удаление прогона);</li>
 *   <li>write — только при {@code ProjectStatus.ACTIVE}.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class ExecutionAccessService {

    private final ProjectClient projectClient;
    private final ProjectMemberClient memberClient;

    /** Проект или 404; не-участнику — 403 (repository-service сам проверяет членство). */
    public ProjectSummary requireProject(UUID projectId) {
        try {
            return projectClient.getById(projectId);
        } catch (FeignException.NotFound e) {
            throw new ResourceNotFoundException(
                    ErrorCode.PROJECT_NOT_FOUND, "Project not found: " + projectId);
        } catch (FeignException.Forbidden e) {
            throw new ForbiddenException("Access to project denied");
        } catch (FeignException e) {
            throw new ServiceUnavailableException(
                    ErrorCode.REPOSITORY_UNAVAILABLE, "Repository service unavailable");
        }
    }

    /** Членство в проекте: успешный {@link #requireProject} уже его доказывает. */
    public ProjectSummary requireMember(UUID projectId) {
        return requireProject(projectId);
    }

    /** Членство для уже загруженного проекта (повторный вызов не нужен). */
    public void requireMember(ProjectSummary project) {
        // requireProject уже вернул проект только участнику.
    }

    /** Запись запрещена в архивированном проекте (409). */
    public void requireActive(ProjectSummary project) {
        if (project.status() != ProjectStatus.ACTIVE) {
            throw new ConflictException(
                    ErrorCode.PROJECT_ARCHIVED, "Project is archived: " + project.id());
        }
    }

    /** Прогоны и результаты: owner, MANAGER или TESTER. */
    public void requireRunManager(UUID projectId) {
        requireRunManager(requireProject(projectId));
    }

    public void requireRunManager(ProjectSummary project) {
        requireRole(project, true);
    }

    /** Управление проектом: owner или MANAGER. */
    public void requireManager(UUID projectId) {
        requireManager(requireProject(projectId));
    }

    public void requireManager(ProjectSummary project) {
        requireRole(project, false);
    }

    private void requireRole(ProjectSummary project, boolean allowTester) {
        UUID userId = CurrentUserHolder.require().id();
        if (userId.equals(project.ownerId())) {
            return;
        }

        ProjectRole role = getMembership(project.id(), userId).roleInProject();
        boolean allowed = role == ProjectRole.MANAGER
                || (allowTester && role == ProjectRole.TESTER);
        if (!allowed) {
            throw new ForbiddenException("Insufficient project role");
        }
    }

    private ProjectMemberDto getMembership(UUID projectId, UUID userId) {
        try {
            return memberClient.get(projectId, userId);
        } catch (FeignException.NotFound e) {
            // 404 — строки в project_members нет (не участник).
            throw new ForbiddenException("Access to project denied");
        } catch (FeignException.Forbidden e) {
            // 403 — вызывающий сам не имеет доступа к проекту.
            throw new ForbiddenException("Access to project denied");
        } catch (FeignException e) {
            throw new ServiceUnavailableException(
                    ErrorCode.REPOSITORY_UNAVAILABLE, "Repository service unavailable");
        }
    }
}
