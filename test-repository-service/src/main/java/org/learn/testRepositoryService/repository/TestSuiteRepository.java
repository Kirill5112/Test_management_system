package org.learn.testRepositoryService.repository;

import org.learn.testRepositoryService.entity.TestSuite;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.UUID;

public interface TestSuiteRepository
        extends JpaRepository<TestSuite, UUID>, JpaSpecificationExecutor<TestSuite> {

    boolean existsByProjectIdAndName(UUID projectId, String name);

    Page<TestSuite> findAllByProjectId(UUID projectId, Pageable pageable);

    Page<TestSuite> findAllByProjectIdAndParentSuiteId(
            UUID projectId, UUID parentSuiteId, Pageable pageable);

    Page<TestSuite> findAllByProjectIdAndParentSuiteIdIsNull(
            UUID projectId, Pageable pageable);
}
