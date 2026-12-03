package org.learn.testRepositoryService.dto.testcase;

import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.util.UUID;

/** Перемещение кейса в другой набор (PATCH /test-cases/{id}/suite). */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TestCaseMoveRequest {

    @NotNull
    private UUID suiteId;
}
