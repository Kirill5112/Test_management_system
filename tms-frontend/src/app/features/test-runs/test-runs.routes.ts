import { Routes } from '@angular/router';

export const TEST_RUN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('pages/test.run.list.component')
        .then(m => m.TestRunListComponent),
  },
  {
    path: 'new',
    loadComponent: () =>
      import('pages/test.run.form.component')
        .then(m => m.TestRunFormComponent),
  },
  {
    path: ':id',
    loadComponent: () =>
      import('pages/test.run.detail.component')
        .then(m => m.TestRunDetailComponent),
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('pages/test.run.form.component')
        .then(m => m.TestRunFormComponent),
  },
];
