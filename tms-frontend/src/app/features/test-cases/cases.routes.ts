import { Routes } from '@angular/router';

/** Подмаршруты `/cases` проекта: плоский список, создание, просмотр/правка. */
export const TEST_CASES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Test cases',
    loadComponent: () =>
      import('./pages/case-list.component').then(m => m.CaseListComponent),
  },
  {
    path: 'new',
    title: 'New test case',
    loadComponent: () =>
      import('./pages/case-form.component').then(m => m.CaseFormComponent),
  },
  {
    path: ':caseId/edit',
    title: 'Edit test case',
    loadComponent: () =>
      import('./pages/case-form.component').then(m => m.CaseFormComponent),
  },
  {
    path: ':caseId',
    title: 'Test case',
    loadComponent: () =>
      import('./pages/case-detail.component').then(m => m.CaseDetailComponent),
  },
];
