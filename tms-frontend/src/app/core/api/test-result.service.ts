import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  TestResult, TestResultCreateRequest, TestResultStatus,
  TestResultUpdateRequest,
} from '../models/test-result.model';
import {PageResponse} from '../models/page.model';
import {toHttpParams} from './http-params.util';

@Injectable({ providedIn: 'root' })
export class TestResultService {
  private readonly base = '/api/execution/test-results';

  constructor(private readonly http: HttpClient) {}

  list(params: {
    testRunId: string;
    status?: TestResultStatus;
    page: number;
    size: number;
    sort?: string;
  }): Observable<PageResponse<TestResult>> {
    return this.http.get<PageResponse<TestResult>>(this.base, {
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
