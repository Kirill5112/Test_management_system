package org.learn.testRepositoryService.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.learn.dto.PageResponse;
import org.learn.enums.ProjectStatus;
import org.learn.testRepositoryService.dto.project.ProjectCreateRequest;
import org.learn.testRepositoryService.dto.project.ProjectResponse;
import org.learn.testRepositoryService.dto.project.ProjectUpdateRequest;
import org.learn.testRepositoryService.service.ProjectAccessService;
import org.learn.testRepositoryService.service.ProjectService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.UUID;

@RestController
@RequestMapping("/projects")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectService projectService;
    private final ProjectAccessService accessService;

    @PostMapping
    public ResponseEntity<ProjectResponse> create(@Valid @RequestBody ProjectCreateRequest request,
                                                  UriComponentsBuilder uriBuilder) {
        ProjectResponse created = projectService.create(request);
        return ResponseEntity
                .created(uriBuilder.path("/projects/{id}").buildAndExpand(created.id()).toUri())
                .body(created);
    }

    /** Только проекты, где текущий пользователь owner или участник (Б-8). */
    @GetMapping
    public PageResponse<ProjectResponse> list(
            @RequestParam(required = false) ProjectStatus status,
            @PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
        return projectService.findAll(status, pageable);
    }

    @GetMapping("/{id}")
    public ProjectResponse getById(@PathVariable UUID id) {
        accessService.requireMember(id);
        return projectService.findById(id);
    }

    @GetMapping("/by-key/{key}")
    public ProjectResponse getByKey(@PathVariable String key) {
        ProjectResponse project = projectService.findByKey(key);
        accessService.requireMember(project.id());
        return project;
    }

    @PutMapping("/{id}")
    public ProjectResponse update(@PathVariable UUID id,
                                  @Valid @RequestBody ProjectUpdateRequest request) {
        accessService.requireManager(id);
        return projectService.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        accessService.requireManager(id);
        projectService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
