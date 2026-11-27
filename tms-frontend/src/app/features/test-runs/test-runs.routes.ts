import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { testRunFeature } from './store/test-run.reducer';
import { TestRunEffects } from './store/test-run.effects';

export const TEST_RUN_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: testRunFeature.name, reducer: testRunFeature.reducer }),
      provideEffects(TestRunEffects),
    ],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/test-run-list.component')
            .then(m => m.TestRunListComponent),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./pages/test-run-form.component')
            .then(m => m.TestRunFormComponent),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./pages/test-run-detail.component')
            .then(m => m.TestRunDetailComponent),
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./pages/test-run-form.component')
            .then(m => m.TestRunFormComponent),
      },
    ],
  },
];
