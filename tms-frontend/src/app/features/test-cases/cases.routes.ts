import { Routes } from '@angular/router';

/** Подмаршруты `/cases` проекта: плоский список, создание, просмотр/правка. */
export const TEST_CASES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/case-list.component').then(m => m.CaseListComponent),
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/case-form.component').then(m => m.CaseFormComponent),
  },
  {
    path: ':caseId/edit',
    loadComponent: () =>
      import('./pages/case-form.component').then(m => m.CaseFormComponent),
  },
  {
    path: ':caseId',
    loadComponent: () =>
      import('./pages/case-detail.component').then(m => m.CaseDetailComponent),
  },
];
