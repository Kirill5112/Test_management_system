/**
 * Сырой Spring `Page<T>` (0-based номер страницы в `number`).
 * Используется: /test-results (обязателен ?testRunId=), /users.
 */
export interface SpringPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}
