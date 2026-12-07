package org.learn.testExecutionService.client;

import org.learn.enums.ProjectStatus;

import java.util.UUID;

/** Сводка проекта, необходимая для проверок прав. */
public record ProjectSummary(UUID id, ProjectStatus status, UUID ownerId) {}
