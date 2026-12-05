export type BugStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'REJECTED';
export type BugSeverity = 'BLOCKER' | 'CRITICAL' | 'MAJOR' | 'MINOR' | 'TRIVIAL';
export type BugPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export const BUG_STATUSES: BugStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'];
export const BUG_SEVERITIES: BugSeverity[] = ['BLOCKER', 'CRITICAL', 'MAJOR', 'MINOR', 'TRIVIAL'];
export const BUG_PRIORITIES: BugPriority[] = ['HIGH', 'MEDIUM', 'LOW'];

/** Статусы, при которых бэкенд держит `resolvedAt`; в остальных он его обнуляет. */
export const BUG_RESOLVED_STATUSES: BugStatus[] = ['RESOLVED', 'CLOSED'];

export interface BugReport {
  id: string;
  testResultId: string | null;
  projectId: string;
  title: string;
  description: string | null;
  status: BugStatus;
  severity: BugSeverity;
  priority: BugPriority;
  assigneeId: string | null;
  reporterId: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BugReportCreateRequest {
  testResultId?: string | null;
  projectId: string;
  title: string;
  description?: string | null;
  severity: BugSeverity;
  priority: BugPriority;
  assigneeId?: string | null;
  reporterId: string;
}

/**
 * Ввод формы создания: `projectId` берётся из контекста маршрута, `reporterId` —
 * из `CurrentUserService`, `testResultId` — из query-параметра. Все три
 * подставляет `BugReportService`.
 */
export type BugReportCreateInput = Omit<BugReportCreateRequest, 'projectId' | 'reporterId'>;

/**
 * Update: `testResultId`, `projectId` и `reporterId` на сервере неизменяемы —
 * их нет в запросе, перенос бага на другой результат возможен только созданием нового.
 */
export interface BugReportUpdateRequest {
  title: string;
  description?: string | null;
  status: BugStatus;
  severity: BugSeverity;
  priority: BugPriority;
  assigneeId?: string | null;
}
