import { Routes } from '@angular/router';

/**
 * Подмаршруты `/suites` проекта. Сторы `testSuites`/`testCases` объявлены на
 * общем pathless-родителе в `projects.routes.ts`, чтобы переживать переходы
 * между `/suites` и `/cases`.
 */
export const TEST_SUITES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/suite-tree.component').then(m => m.SuiteTreeComponent),
  },
  {
    path: ':suiteId',
    loadComponent: () =>
      import('./pages/suite-tree.component').then(m => m.SuiteTreeComponent),
  },
];
