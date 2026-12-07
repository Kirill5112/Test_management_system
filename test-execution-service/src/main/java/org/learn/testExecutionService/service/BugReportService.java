package org.learn.testExecutionService.service;

import feign.FeignException;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.learn.dto.PageResponse;
import org.learn.enums.BugSeverity;
import org.learn.enums.BugStatus;
import org.learn.enums.ErrorCode;
import org.learn.exception.BadRequestException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.exception.ServiceUnavailableException;
import org.learn.security.CurrentUserHolder;
import org.learn.testExecutionService.client.ProjectMemberClient;
import org.learn.testExecutionService.client.ProjectSummary;
import org.learn.testExecutionService.dto.bugreport.BugReportCreateRequest;
import org.learn.testExecutionService.dto.bugreport.BugReportResponse;
import org.learn.testExecutionService.dto.bugreport.BugReportUpdateRequest;
import org.learn.testExecutionService.entity.BugReport;
import org.learn.testExecutionService.mapper.BugReportMapper;
import org.learn.testExecutionService.repository.BugReportRepository;
import org.learn.testExecutionService.repository.TestResultRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class BugReportService {

    private final BugReportRepository bugReportRepository;
    private final BugReportMapper bugReportMapper;
    private final ExecutionAccessService accessService;
    private final ProjectMemberClient projectMemberClient;
    private final TestResultRepository testResultRepository;

    public BugReportResponse create(BugReportCreateRequest request) {
        ProjectSummary project = accessService.requireProject(request.getProjectId());
        accessService.requireActive(project);
        accessService.requireMember(project);

        if (request.getAssigneeId() != null) {
            validateAssigneeIsProjectMember(request.getProjectId(), request.getAssigneeId());
        }

        if (request.getTestResultId() != null) {
            validateTestResultExists(request.getTestResultId());
        }

        BugReport bugReport = bugReportMapper.toEntity(request);
        bugReport.setReporterId(CurrentUserHolder.require().id());
        bugReport.setStatus(BugStatus.OPEN);
        bugReport.setResolvedAt(null);

        BugReport saved = bugReportRepository.save(bugReport);
        return bugReportMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public BugReportResponse getById(UUID id) {
        BugReport bugReport = findById(id);
        accessService.requireMember(bugReport.getProjectId());
        return bugReportMapper.toResponse(bugReport);
    }

    @Transactional(readOnly = true)
    public PageResponse<BugReportResponse> list(
            UUID projectId,
            BugStatus status,
            BugSeverity severity,
            UUID assigneeId,
            UUID reporterId,
            Pageable pageable
    ) {
        if (projectId == null) {
            throw new BadRequestException(ErrorCode.INVALID_REQUEST, "projectId is required");
        }
        accessService.requireMember(projectId);

        Specification<BugReport> spec = buildSpecification(
                projectId, status, severity, assigneeId, reporterId
        );

        Page<BugReportResponse> page = bugReportRepository
                .findAll(spec, pageable)
                .map(bugReportMapper::toResponse);

        return PageResponse.of(page);
    }

    public BugReportResponse update(UUID id, BugReportUpdateRequest request) {
        BugReport bugReport = findById(id);
        requireWriteAccess(bugReport);

        if (request.getAssigneeId() != null) {
            validateAssigneeIsProjectMember(bugReport.getProjectId(), request.getAssigneeId());
        }

        bugReportMapper.updateEntity(request, bugReport);
        applyResolvedAt(bugReport);

        BugReport saved = bugReportRepository.save(bugReport);
        return bugReportMapper.toResponse(saved);
    }

    public void delete(UUID id) {
        BugReport bugReport = findById(id);
        requireWriteAccess(bugReport);
        bugReportRepository.delete(bugReport);
    }

    // --- helpers ----------------------------------------------------------

    private BugReport findById(UUID id) {
        return bugReportRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.BUG_REPORT_NOT_FOUND,
                        "Bug report not found: " + id
                ));
    }

    /** Баги ведёт любой участник активного проекта. */
    private void requireWriteAccess(BugReport bugReport) {
        ProjectSummary project = accessService.requireProject(bugReport.getProjectId());
        accessService.requireActive(project);
        accessService.requireMember(project);
    }

    /**
     * RESOLVED/CLOSED получают отметку решения, любой другой статус её теряет:
     * переоткрытый (OPEN/IN_PROGRESS/REJECTED) баг не должен хранить
     * resolvedAt от предыдущего цикла жизни.
     */
    private void applyResolvedAt(BugReport bugReport) {
        boolean resolved = bugReport.getStatus() == BugStatus.RESOLVED
                || bugReport.getStatus() == BugStatus.CLOSED;

        if (resolved) {
            if (bugReport.getResolvedAt() == null) {
                bugReport.setResolvedAt(OffsetDateTime.now());
            }
        } else {
            bugReport.setResolvedAt(null);
        }
    }

    /**
     * Assignee обязан быть участником проекта бага (гэп Б-7): пользователь может
     * существовать в системе, но не иметь отношения к проекту.
     */
    private void validateAssigneeIsProjectMember(UUID projectId, UUID assigneeId) {
        try {
            projectMemberClient.get(projectId, assigneeId);
        } catch (FeignException.NotFound | FeignException.Forbidden e) {
            throw new BadRequestException(
                    ErrorCode.BUG_ASSIGNEE_NOT_PROJECT_MEMBER,
                    "Assignee is not a project member: " + assigneeId
            );
        } catch (FeignException e) {
            throw new ServiceUnavailableException(
                    ErrorCode.REPOSITORY_UNAVAILABLE,
                    "Repository service unavailable"
            );
        }
    }

    private void validateTestResultExists(UUID testResultId) {
        if (!testResultRepository.existsById(testResultId)) {
            throw new ResourceNotFoundException(
                    ErrorCode.TEST_RESULT_NOT_FOUND,
                    "Test result not found: " + testResultId
            );
        }
    }

    private Specification<BugReport> buildSpecification(
            UUID projectId,
            BugStatus status,
            BugSeverity severity,
            UUID assigneeId,
            UUID reporterId
    ) {
        return (root, query, cb) -> {
            var predicates = new ArrayList<Predicate>();

            if (projectId != null) {
                predicates.add(cb.equal(root.get("projectId"), projectId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (severity != null) {
                predicates.add(cb.equal(root.get("severity"), severity));
            }
            if (assigneeId != null) {
                predicates.add(cb.equal(root.get("assigneeId"), assigneeId));
            }
            if (reporterId != null) {
                predicates.add(cb.equal(root.get("reporterId"), reporterId));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
