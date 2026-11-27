/**
 * Ответ repo/exec-сервисов, где контроллер возвращает `org.learn.dto.PageResponse`.
 * Используется: /projects, /test-suites, /test-cases, /project-members, /test-runs, /bug-reports.
 */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
