import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../models/page-response.model';
import {
  TestSuite, TestSuiteCreateInput, TestSuiteUpdateRequest,
} from '../models/test-suite.model';
import { toHttpParams } from './http-params.util';

export interface TestSuiteListQuery {
  projectId?: string;
  parentSuiteId?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/** `/test-suites` отдаёт `PageResponse` (page-стиль). */
@Injectable({ providedIn: 'root' })
export class TestSuiteService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/repository/test-suites`;

  list(query: TestSuiteListQuery): Observable<PageResponse<TestSuite>> {
    return this.http.get<PageResponse<TestSuite>>(this.base, {
      params: toHttpParams(query),
    });
  }

  getById(id: string): Observable<TestSuite> {
    return this.http.get<TestSuite>(`${this.base}/${id}`);
  }

  /** `projectId` — из контекста маршрута, подставляется здесь, а не в форме. */
  create(projectId: string, input: TestSuiteCreateInput): Observable<TestSuite> {
    return this.http.post<TestSuite>(this.base, { ...input, projectId });
  }

  update(id: string, request: TestSuiteUpdateRequest): Observable<TestSuite> {
    return this.http.put<TestSuite>(`${this.base}/${id}`, request);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
