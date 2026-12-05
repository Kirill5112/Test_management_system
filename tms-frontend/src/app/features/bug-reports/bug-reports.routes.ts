import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { bugReportFeature } from './store/bug-report.reducer';
import { bugReportEffects } from './store/bug-report.effects';

/**
 * Подмаршруты `/bugs` проекта. Стор `bugReports` объявлен здесь — он нужен
 * списку и деталям; форма работает через API-сервис и переживает пересоздание.
 * Все экраны под `projectViewGuard` (см. `projects.routes.ts`).
 */
export const BUG_REPORTS_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: bugReportFeature.name, reducer: bugReportFeature.reducer }),
      provideEffects(bugReportEffects),
    ],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/bug-list.component').then(m => m.BugListComponent),
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./pages/bug-form.component').then(m => m.BugFormComponent),
      },
      {
        path: ':bugId/edit',
        loadComponent: () =>
          import('./pages/bug-form.component').then(m => m.BugFormComponent),
      },
      {
        path: ':bugId',
        loadComponent: () =>
          import('./pages/bug-detail.component').then(m => m.BugDetailComponent),
      },
    ],
  },
];
