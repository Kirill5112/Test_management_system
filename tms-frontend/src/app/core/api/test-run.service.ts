import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  TestRun, TestRunCreateRequest, TestRunStatus, TestRunUpdateRequest,
} from '../models/test-run.model';
import {PageResponse} from '../models/page.model';
import {toHttpParams} from './http-params.util';

@Injectable({ providedIn: 'root' })
export class TestRunService {
  private readonly base = '/api/execution/test-runs';

  constructor(private readonly http: HttpClient) {}

  list(params: {
    projectId?: string;
    status?: TestRunStatus;
    page: number;
    size: number;
    sort?: string;
  }): Observable<PageResponse<TestRun>> {
    return this.http.get<PageResponse<TestRun>>(this.base, {
      params: toHttpParams(params),
    });
  }

  getById(id: string): Observable<TestRun> {
    return this.http.get<TestRun>(`${this.base}/${id}`);
  }

  create(request: TestRunCreateRequest): Observable<TestRun> {
    return this.http.post<TestRun>(this.base, request);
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
