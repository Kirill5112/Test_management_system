import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  TestResult, TestResultCreateRequest, TestResultStatus,
  TestResultUpdateRequest,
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
  private readonly base = `${environment.apiUrl}/execution/test-results`;

  list(params: TestResultListQuery): Observable<SpringPage<TestResult>> {
    return this.http.get<SpringPage<TestResult>>(this.base, {
      params: toHttpParams(params),
    });
  }

  getById(id: string): Observable<TestResult> {
    return this.http.get<TestResult>(`${this.base}/${id}`);
  }

  create(request: TestResultCreateRequest): Observable<TestResult> {
    return this.http.post<TestResult>(this.base, request);
  }

  update(id: string, request: TestResultUpdateRequest): Observable<TestResult> {
    return this.http.put<TestResult>(`${this.base}/${id}`, request);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
