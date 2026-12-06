import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RunSummary } from '../models/run-summary.model';
import { toHttpParams } from './http-params.util';

/**
 * Статистика прогона. Считается на сервере (`COUNT` по статусам), поэтому не
 * зависит от количества результатов в прогоне — гэп Б-15 закрыт 05.12.2026.
 */
@Injectable({ providedIn: 'root' })
export class RunSummaryService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/execution/test-results`;

  load(testRunId: string): Observable<RunSummary> {
    return this.http.get<RunSummary>(`${this.base}/summary`, {
      params: toHttpParams({ testRunId }),
    });
  }
}
