package org.learn.testRepositoryService.dto.project;

import jakarta.validation.constraints.*;

public record ProjectCreateRequest(
        @NotBlank
        @Size(max = 20)
        @Pattern(regexp = "^[A-Z][A-Z0-9_]*$",
                message = "must start with uppercase letter and contain only A-Z, 0-9, _")
        String key,

        @NotBlank
        @Size(max = 255)
        String name,

        String description
) {}
