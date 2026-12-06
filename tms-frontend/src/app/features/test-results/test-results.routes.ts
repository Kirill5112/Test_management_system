import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { testResultsReducer } from './store/test-result.reducer';
import { testResultEffects } from './store/test-result.effects';

/**
 * Результаты живут только внутри прогона: `/projects/:projectId/runs/:runId/results`.
 * Глобального экрана результатов нет.
 */
export const TEST_RESULTS_ROUTES: Routes = [
  {
    path: ':runId/results',
    title: 'Test results',
    providers: [
      provideState({ name: 'testResults', reducer: testResultsReducer }),
      provideEffects(testResultEffects),
    ],
    loadComponent: () =>
      import('./pages/test-result-list.component').then((m) => m.TestResultListComponent),
  },
];
