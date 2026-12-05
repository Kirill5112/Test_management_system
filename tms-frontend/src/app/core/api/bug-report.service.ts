import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CurrentUserService } from '../auth/current-user.service';
import { PageResponse } from '../models/page-response.model';
import {
  BugReport, BugReportCreateInput, BugReportUpdateRequest, BugSeverity, BugStatus,
} from '../models/bug-report.model';
import { toHttpParams } from './http-params.util';

export interface BugReportListQuery {
  projectId?: string;
  status?: BugStatus;
  severity?: BugSeverity;
  assigneeId?: string;
  reporterId?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/** `/bug-reports` отдаёт `PageResponse` (page-стиль), по умолчанию `sort=createdAt,desc`. */
@Injectable({ providedIn: 'root' })
export class BugReportService {
  private readonly http = inject(HttpClient);
  private readonly currentUser = inject(CurrentUserService);
  private readonly base = `${environment.apiUrl}/execution/bug-reports`;

  list(query: BugReportListQuery = {}): Observable<PageResponse<BugReport>> {
    return this.http.get<PageResponse<BugReport>>(this.base, {
      params: toHttpParams(query),
    });
  }

  getById(id: string): Observable<BugReport> {
    return this.http.get<BugReport>(`${this.base}/${id}`);
  }

  /**
   * `projectId` — из контекста маршрута, `reporterId` — текущий пользователь
   * (автор не выбирается в форме). `testResultId` приходит из query-параметра.
   */
  create(projectId: string, input: BugReportCreateInput): Observable<BugReport> {
    return this.http.post<BugReport>(this.base, {
      ...input,
      projectId,
      reporterId: this.currentUser.userId(),
    });
  }

  update(id: string, request: BugReportUpdateRequest): Observable<BugReport> {
    return this.http.put<BugReport>(`${this.base}/${id}`, request);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
