import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { testResultsReducer } from './store/test-result.reducer';
import { testResultEffects } from './store/test-result.effects';

export const TEST_RESULTS_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: 'testResults', reducer: testResultsReducer }),
      provideEffects(testResultEffects),
    ],
    loadComponent: () =>
      import('./pages/test-result-list.component').then((m) => m.TestResultListComponent),
  },
];
