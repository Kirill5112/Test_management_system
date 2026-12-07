package org.learn.testExecutionService.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.UUID;

@FeignClient(
        name = "test-repository-service",
        contextId = "projectMemberClient"
)
public interface ProjectMemberClient {

    /** 404 — не участник; 403 — вызывающий не имеет доступа к проекту. */
    @GetMapping("/project-members/{projectId}/{userId}")
    ProjectMemberDto get(@PathVariable("projectId") UUID projectId,
                         @PathVariable("userId") UUID userId);
}
