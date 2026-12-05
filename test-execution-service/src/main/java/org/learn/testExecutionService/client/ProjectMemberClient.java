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

    /** 404 `PROJECT_MEMBER_NOT_FOUND`, если пользователь не участник проекта. */
    @GetMapping("/project-members/{projectId}/{userId}")
    void checkMembership(@PathVariable("projectId") UUID projectId,
                         @PathVariable("userId") UUID userId);
}
