package org.learn.testRepositoryService.repository;

import org.learn.testRepositoryService.entity.TestCase;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface TestCaseRepository
        extends JpaRepository<TestCase, UUID>, JpaSpecificationExecutor<TestCase> {

    boolean existsBySuiteId(UUID suiteId);

    Page<TestCase> findAllBySuiteId(UUID suiteId, Pageable pageable);

    /** Фильтр по проекту через скалярный `suiteId` (связи `@ManyToOne` запрещены). */
    @Query("""
           select tc from TestCase tc
           where tc.suiteId in (select s.id from TestSuite s where s.projectId = :projectId)
           """)
    Page<TestCase> findAllByProjectId(@Param("projectId") UUID projectId, Pageable pageable);
}
