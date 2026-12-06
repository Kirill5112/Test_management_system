import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { testRunFeature } from './store/test-run.reducer';
import { testRunEffects } from './store/test-run.effects';
import { TEST_RESULTS_ROUTES } from '../test-results/test-results.routes';

/**
 * Подмаршруты проекта: монтируются как `children` у `/projects/:projectId/runs`.
 * `projectId` приходит из контекста проекта, `runId` — из URL.
 */
export const TEST_RUN_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: testRunFeature.name, reducer: testRunFeature.reducer }),
      provideEffects(testRunEffects),
    ],
    children: [
      {
        path: '',
        title: 'Test runs',
        loadComponent: () =>
          import('./pages/test-run-list.component')
            .then(m => m.TestRunListComponent),
      },
      {
        path: 'new',
        title: 'New test run',
        loadComponent: () =>
          import('./pages/test-run-form.component')
            .then(m => m.TestRunFormComponent),
      },
      {
        path: ':runId/edit',
        title: 'Edit test run',
        loadComponent: () =>
          import('./pages/test-run-form.component')
            .then(m => m.TestRunFormComponent),
      },
      ...TEST_RESULTS_ROUTES,
      {
        path: ':runId',
        title: 'Test run',
        loadComponent: () =>
          import('./pages/test-run-detail.component')
            .then(m => m.TestRunDetailComponent),
      },
    ],
  },
];
