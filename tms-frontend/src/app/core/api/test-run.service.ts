import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CurrentUserService } from '../auth/current-user.service';
import {
  TestRun, TestRunCreateInput, TestRunStatus, TestRunUpdateRequest,
} from '../models/test-run.model';
import { PageResponse } from '../models/page-response.model';
import { toHttpParams } from './http-params.util';

export interface TestRunListQuery {
  projectId?: string;
  status?: TestRunStatus;
  page?: number;
  size?: number;
  sort?: string;
}

@Injectable({ providedIn: 'root' })
export class TestRunService {
  private readonly http = inject(HttpClient);
  private readonly currentUser = inject(CurrentUserService);
  private readonly base = `${environment.apiUrl}/execution/test-runs`;

  list(params: TestRunListQuery): Observable<PageResponse<TestRun>> {
    return this.http.get<PageResponse<TestRun>>(this.base, {
      params: toHttpParams(params),
    });
  }

  getById(id: string): Observable<TestRun> {
    return this.http.get<TestRun>(`${this.base}/${id}`);
  }

  /** `projectId` — из URL, `createdById` — текущий пользователь. */
  create(projectId: string, input: TestRunCreateInput): Observable<TestRun> {
    return this.http.post<TestRun>(this.base, {
      ...input,
      projectId,
      createdById: this.currentUser.userId(),
    });
  }

  update(id: string, request: TestRunUpdateRequest): Observable<TestRun> {
    return this.http.put<TestRun>(`${this.base}/${id}`, request);
  }

  start(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.base}/${id}/start`, {});
  }

  complete(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.base}/${id}/complete`, {});
  }

  abort(id: string): Observable<TestRun> {
    return this.http.patch<TestRun>(`${this.base}/${id}/abort`, {});
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
