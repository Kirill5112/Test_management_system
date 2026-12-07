package org.learn.testExecutionService.client;

import org.learn.enums.ProjectRole;

import java.util.UUID;

/** Информация об участнике проекта для проверок прав. */
public record ProjectMemberDto(UUID projectId, UUID userId, ProjectRole roleInProject) {}
