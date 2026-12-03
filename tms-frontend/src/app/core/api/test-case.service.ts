import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CurrentUserService } from '../auth/current-user.service';
import { PageResponse } from '../models/page-response.model';
import {
  TestCase, TestCaseCreateInput, TestCaseUpdateRequest,
} from '../models/test-case.model';
import { toHttpParams } from './http-params.util';

export interface TestCaseListQuery {
  suiteId?: string;
  /** Фильтр по проекту (Б-4) — все кейсы проекта одним запросом. */
  projectId?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/** `/test-cases` отдаёт `PageResponse` (page-стиль). */
@Injectable({ providedIn: 'root' })
export class TestCaseService {
  private readonly http = inject(HttpClient);
  private readonly currentUser = inject(CurrentUserService);
  private readonly base = `${environment.apiUrl}/repository/test-cases`;

  list(query: TestCaseListQuery): Observable<PageResponse<TestCase>> {
    return this.http.get<PageResponse<TestCase>>(this.base, {
      params: toHttpParams(query),
    });
  }

  getById(id: string): Observable<TestCase> {
    return this.http.get<TestCase>(`${this.base}/${id}`);
  }

  /** `suiteId` — из контекста, `createdById` — текущий пользователь. */
  create(suiteId: string, input: TestCaseCreateInput): Observable<TestCase> {
    return this.http.post<TestCase>(this.base, {
      ...input,
      suiteId,
      createdById: this.currentUser.userId(),
    });
  }

  update(id: string, request: TestCaseUpdateRequest): Observable<TestCase> {
    return this.http.put<TestCase>(`${this.base}/${id}`, request);
  }

  /** Перемещение кейса в другой набор того же проекта (Б-14). */
  move(id: string, suiteId: string): Observable<TestCase> {
    return this.http.patch<TestCase>(`${this.base}/${id}/suite`, { suiteId });
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
