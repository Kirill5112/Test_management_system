package org.learn.testExecutionService.service;

import feign.FeignException;
import lombok.RequiredArgsConstructor;
import org.learn.dto.RunSummaryResponse;
import org.learn.enums.ErrorCode;
import org.learn.enums.TestResultStatus;
import org.learn.enums.TestRunStatus;
import org.learn.exception.ConflictException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.exception.ServiceUnavailableException;
import org.learn.security.CurrentUserHolder;
import org.learn.testExecutionService.client.ProjectSummary;
import org.learn.testExecutionService.client.TestCaseClient;
import org.learn.testExecutionService.dto.testresult.TestResultCreateRequest;
import org.learn.testExecutionService.dto.testresult.TestResultResponse;
import org.learn.testExecutionService.dto.testresult.TestResultUpdateRequest;
import org.learn.testExecutionService.entity.TestResult;
import org.learn.testExecutionService.entity.TestRun;
import org.learn.testExecutionService.mapper.TestResultMapper;
import org.learn.testExecutionService.repository.TestResultRepository;
import org.learn.testExecutionService.repository.TestRunRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class TestResultService {

    private final TestResultRepository testResultRepository;
    private final TestRunRepository testRunRepository;
    private final TestResultMapper testResultMapper;
    private final ExecutionAccessService accessService;
    private final TestCaseClient testCaseClient;

    public TestResultResponse create(TestResultCreateRequest request) {
        TestRun run = requireRunInProgress(request.testRunId());

        if (testResultRepository.existsByTestRunIdAndTestCaseId(request.testRunId(), request.testCaseId())) {
            throw new ConflictException(
                    ErrorCode.TEST_RESULT_ALREADY_EXISTS,
                    "Result for testCase " + request.testCaseId()
                            + " already exists in run " + request.testRunId());
        }

        validateTestCaseExists(request.testCaseId());

        TestResult entity = testResultMapper.toEntity(request);
        entity.setExecutedById(CurrentUserHolder.require().id());
        entity.setExecutedAt(OffsetDateTime.now());

        TestResult saved = testResultRepository.save(entity);
        return testResultMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<TestResultResponse> list(UUID testRunId, TestResultStatus status, Pageable pageable) {
        TestRun run = findRunOrThrow(testRunId);
        accessService.requireMember(run.getProjectId());

        Page<TestResult> page = (status == null)
                ? testResultRepository.findByTestRunId(testRunId, pageable)
                : testResultRepository.findByTestRunIdAndStatus(testRunId, status, pageable);
        return page.map(testResultMapper::toResponse);
    }

    /**
     * Агрегированная статистика прогона (Б-15): сервер считает распределение
     * по статусам, клиент не выгружает все результаты.
     *
     * <p>Пять count-запросов по индексу {@code (test_run_id)} дешевле, чем
     * выгрузка страниц результатов на клиент; при необходимости сворачиваются
     * в один {@code GROUP BY} без изменения контракта.
     */
    @Transactional(readOnly = true)
    public RunSummaryResponse summary(UUID testRunId) {
        TestRun run = findRunOrThrow(testRunId);
        accessService.requireMember(run.getProjectId());

        return new RunSummaryResponse(
                testResultRepository.countByTestRunId(testRunId),
                testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.PASSED),
                testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.FAILED),
                testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.BLOCKED),
                testResultRepository.countByTestRunIdAndStatus(testRunId, TestResultStatus.SKIPPED));
    }

    @Transactional(readOnly = true)
    public TestResultResponse getById(UUID id) {
        TestResult entity = findOrThrow(id);
        TestRun run = findRunOrThrow(entity.getTestRunId());
        accessService.requireMember(run.getProjectId());
        return testResultMapper.toResponse(entity);
    }

    public TestResultResponse update(UUID id, TestResultUpdateRequest request) {
        TestResult entity = findOrThrow(id);
        requireRunInProgress(entity.getTestRunId());

        testResultMapper.updateEntity(request, entity);
        // Кто правил результат — тот и исполнитель.
        entity.setExecutedById(CurrentUserHolder.require().id());
        entity.setExecutedAt(OffsetDateTime.now());

        return testResultMapper.toResponse(testResultRepository.save(entity));
    }

    public void delete(UUID id) {
        TestResult entity = findOrThrow(id);
        requireRunInProgress(entity.getTestRunId());
        testResultRepository.delete(entity);
    }

    // --- helpers ----------------------------------------------------------

    private TestResult findOrThrow(UUID id) {
        return testResultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.TEST_RESULT_NOT_FOUND, "TestResult not found: " + id));
    }

    private TestRun findRunOrThrow(UUID testRunId) {
        return testRunRepository.findById(testRunId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.TEST_RUN_NOT_FOUND, "TestRun not found: " + testRunId));
    }

    /**
     * Результаты разрешены только в IN_PROGRESS и только участнику с правом
     * вести прогон (owner / MANAGER / TESTER) в активном проекте.
     */
    private TestRun requireRunInProgress(UUID testRunId) {
        TestRun run = findRunOrThrow(testRunId);

        ProjectSummary project = accessService.requireProject(run.getProjectId());
        accessService.requireActive(project);
        accessService.requireRunManager(project);

        if (run.getStatus() != TestRunStatus.IN_PROGRESS) {
            throw new ConflictException(
                    ErrorCode.TEST_RUN_INVALID_STATE,
                    "TestRun " + testRunId + " is " + run.getStatus() + "; results allowed only in IN_PROGRESS");
        }
        return run;
    }

    private void validateTestCaseExists(UUID testCaseId) {
        try {
            testCaseClient.checkExists(testCaseId);
        } catch (FeignException.NotFound e) {
            throw new ResourceNotFoundException(
                    ErrorCode.TEST_CASE_NOT_FOUND,
                    "Test case not found: " + testCaseId);
        } catch (FeignException e) {
            throw new ServiceUnavailableException(
                    ErrorCode.REPOSITORY_UNAVAILABLE,
                    "Repository service unavailable");
        }
    }
}
