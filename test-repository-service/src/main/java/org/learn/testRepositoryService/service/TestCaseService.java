package org.learn.testRepositoryService.service;

import lombok.RequiredArgsConstructor;
import org.learn.dto.PageResponse;
import org.learn.enums.ErrorCode;
import org.learn.enums.TestCaseStatus;
import org.learn.exception.BadRequestException;
import org.learn.exception.ResourceNotFoundException;
import org.learn.security.CurrentUserHolder;
import org.learn.testRepositoryService.dto.testcase.TestCaseCreateRequest;
import org.learn.testRepositoryService.dto.testcase.TestCaseResponse;
import org.learn.testRepositoryService.dto.testcase.TestCaseUpdateRequest;
import org.learn.testRepositoryService.entity.TestCase;
import org.learn.testRepositoryService.entity.TestSuite;
import org.learn.testRepositoryService.mapper.TestCaseMapper;
import org.learn.testRepositoryService.repository.TestCaseRepository;
import org.learn.testRepositoryService.repository.TestSuiteRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class TestCaseService {

    private final TestCaseRepository testCaseRepository;
    private final TestSuiteRepository suiteRepository;
    private final TestCaseMapper testCaseMapper;
    private final ProjectAccessService accessService;

    public TestCaseResponse create(TestCaseCreateRequest request) {
        TestSuite suite = validateSuiteExists(request.getSuiteId());
        accessService.requireRepositoryWrite(suite.getProjectId());

        TestCase entity = testCaseMapper.toEntity(request);
        entity.setCreatedById(CurrentUserHolder.require().id());
        if (entity.getStatus() == null) entity.setStatus(TestCaseStatus.DRAFT);

        TestCase saved = testCaseRepository.save(entity);
        return testCaseMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public TestCaseResponse getById(UUID id) {
        TestCase testCase = findById(id);
        accessService.requireMember(projectIdOf(testCase));
        return testCaseMapper.toResponse(testCase);
    }

    @Transactional(readOnly = true)
    public PageResponse<TestCaseResponse> list(UUID projectId, UUID suiteId, Pageable pageable) {
        Page<TestCase> page;
        if (projectId != null) {
            accessService.requireMember(projectId);
            page = testCaseRepository.findAllByProjectId(projectId, pageable);
        } else if (suiteId != null) {
            TestSuite suite = validateSuiteExists(suiteId);
            accessService.requireMember(suite.getProjectId());
            page = testCaseRepository.findAllBySuiteId(suiteId, pageable);
        } else {
            throw new BadRequestException(
                    ErrorCode.INVALID_REQUEST, "projectId or suiteId is required");
        }
        return PageResponse.of(page.map(testCaseMapper::toResponse));
    }

    public TestCaseResponse update(UUID id, TestCaseUpdateRequest request) {
        TestCase entity = findById(id);
        accessService.requireRepositoryWrite(projectIdOf(entity));
        testCaseMapper.updateEntity(request, entity);
        TestCase saved = testCaseRepository.save(entity);
        return testCaseMapper.toResponse(saved);
    }

    /**
     * Перемещение кейса между наборами. Отдельный PATCH вместо `PUT`, чтобы
     * полная форма кейса не могла случайно сменить набор.
     * Целевой набор обязан принадлежать тому же проекту, что и текущий.
     */
    public TestCaseResponse move(UUID id, UUID targetSuiteId) {
        TestCase entity = findById(id);
        TestSuite target = validateSuiteExists(targetSuiteId);
        accessService.requireRepositoryWrite(target.getProjectId());

        if (!targetSuiteId.equals(entity.getSuiteId())) {
            TestSuite current = validateSuiteExists(entity.getSuiteId());
            if (!current.getProjectId().equals(target.getProjectId())) {
                throw new BadRequestException(
                        ErrorCode.TEST_CASE_INVALID_SUITE,
                        "Target suite belongs to another project");
            }
            entity.setSuiteId(targetSuiteId);
        }

        TestCase saved = testCaseRepository.save(entity);
        return testCaseMapper.toResponse(saved);
    }

    public void delete(UUID id) {
        TestCase entity = findById(id);
        accessService.requireRepositoryWrite(projectIdOf(entity));
        testCaseRepository.delete(entity);
    }

    private TestCase findById(UUID id) {
        return testCaseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.TEST_CASE_NOT_FOUND,
                        "Test case not found: " + id));
    }

    private TestSuite validateSuiteExists(UUID suiteId) {
        return suiteRepository.findById(suiteId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.TEST_SUITE_NOT_FOUND,
                        "Test suite not found: " + suiteId));
    }

    private UUID projectIdOf(TestCase testCase) {
        return validateSuiteExists(testCase.getSuiteId()).getProjectId();
    }
}
