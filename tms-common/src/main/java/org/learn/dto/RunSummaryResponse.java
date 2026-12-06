package org.learn.dto;

/**
 * Агрегированная статистика результатов прогона (Б-15).
 *
 * <p>{@code total} включает все четыре статуса, поэтому
 * {@code total = passed + failed + blocked + skipped}.
 *
 * <p>Отличается от {@code TestRunFinishedEvent.Summary}: там {@code skipped}
 * отсутствует, потому что событие фиксирует итог для аудит-лога, а здесь UI
 * показывает распределение по всем статусам.
 */
public record RunSummaryResponse(
        long total,
        long passed,
        long failed,
        long blocked,
        long skipped
) {}
