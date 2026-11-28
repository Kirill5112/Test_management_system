import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CurrentUserService } from '../auth/current-user.service';
import {
  TestResult, TestResultCreateInput, TestResultStatus,
  TestResultUpdateInput,
} from '../models/test-result.model';
import { SpringPage } from '../models/page.model';
import { toHttpParams } from './http-params.util';

export interface TestResultListQuery {
  testRunId: string;
  status?: TestResultStatus;
  page?: number;
  size?: number;
  sort?: string;
}

@Injectable({ providedIn: 'root' })
export class TestResultService {
  private readonly http = inject(HttpClient);
  private readonly currentUser = inject(CurrentUserService);
  private readonly base = `${environment.apiUrl}/execution/test-results`;

  list(params: TestResultListQuery): Observable<SpringPage<TestResult>> {
    return this.http.get<SpringPage<TestResult>>(this.base, {
      params: toHttpParams(params),
    });
  }

  getById(id: string): Observable<TestResult> {
    return this.http.get<TestResult>(`${this.base}/${id}`);
  }

  /** `testRunId` — из URL, `executedById` — текущий пользователь. */
  create(testRunId: string, input: TestResultCreateInput): Observable<TestResult> {
    return this.http.post<TestResult>(this.base, {
      ...input,
      testRunId,
      executedById: this.currentUser.userId(),
    });
  }

  /** `executedById` проставляет сервис: исполнитель — тот, кто вносит результат. */
  update(id: string, input: TestResultUpdateInput): Observable<TestResult> {
    return this.http.put<TestResult>(`${this.base}/${id}`, {
      ...input,
      executedById: this.currentUser.userId(),
    });
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
