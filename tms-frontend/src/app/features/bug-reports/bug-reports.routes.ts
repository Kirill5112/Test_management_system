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
        title: 'Bugs',
        loadComponent: () =>
          import('./pages/bug-list.component').then(m => m.BugListComponent),
      },
      {
        path: 'new',
        title: 'New bug',
        loadComponent: () =>
          import('./pages/bug-form.component').then(m => m.BugFormComponent),
      },
      {
        path: ':bugId/edit',
        title: 'Edit bug',
        loadComponent: () =>
          import('./pages/bug-form.component').then(m => m.BugFormComponent),
      },
      {
        path: ':bugId',
        title: 'Bug',
        loadComponent: () =>
          import('./pages/bug-detail.component').then(m => m.BugDetailComponent),
      },
    ],
  },
];
