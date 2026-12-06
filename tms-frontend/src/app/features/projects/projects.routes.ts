import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { projectsReducer } from './store/projects.reducer';
import { projectsEffects } from './store/projects.effects';
import { ProjectContextStore } from './project-shell/project-context.store';
import { projectContextGuard, projectEditGuard, projectViewGuard } from './project-shell/project-context.guard';
import { testSuiteFeature } from '../test-suites/store/test-suite.reducer';
import { testSuiteEffects } from '../test-suites/store/test-suite.effects';
import { testCaseFeature } from '../test-cases/store/test-case.reducer';
import { testCaseEffects } from '../test-cases/store/test-case.effects';

/**
 * Сегмент `projects/:projectId` объявляется здесь один раз — проектные фичи
 * подключаются как `children` и не содержат его в своих маршрутах.
 */
export const PROJECTS_ROUTES: Routes = [
  {
    path: '',
    providers: [
      provideState({ name: 'projects', reducer: projectsReducer }),
      provideEffects(projectsEffects),
    ],
    children: [
      {
        path: '',
        title: 'Projects',
        loadComponent: () =>
          import('./pages/project-list.component').then(m => m.ProjectListComponent),
      },
      {
        path: 'new',
        title: 'New project',
        loadComponent: () =>
          import('./pages/project-form.component').then(m => m.ProjectFormComponent),
      },
      {
        path: ':projectId',
        canActivate: [projectContextGuard],
        providers: [ProjectContextStore],
        loadComponent: () =>
          import('./project-shell/project-shell.component').then(m => m.ProjectShellComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'overview' },
          {
            path: 'overview',
            title: 'Overview',
            loadComponent: () =>
              import('./pages/project-overview.component').then(m => m.ProjectOverviewComponent),
          },
          {
            path: 'settings',
            title: 'Settings',
            canActivate: [projectEditGuard],
            loadComponent: () =>
              import('./pages/project-settings.component').then(m => m.ProjectSettingsComponent),
          },
          {
            path: 'members',
            canActivate: [projectViewGuard],
            loadChildren: () =>
              import('../project-members/project-members.routes')
                .then(m => m.PROJECT_MEMBERS_ROUTES),
          },
          {
            // Общий родитель для suites/cases: сторы живут на ветке и переживают
            // переходы между деревом наборов и экранами кейсов.
            path: '',
            providers: [
              provideState({ name: testSuiteFeature.name, reducer: testSuiteFeature.reducer }),
              provideEffects(testSuiteEffects),
              provideState({ name: testCaseFeature.name, reducer: testCaseFeature.reducer }),
              provideEffects(testCaseEffects),
            ],
            children: [
              {
                path: 'suites',
                canActivate: [projectViewGuard],
                loadChildren: () =>
                  import('../test-suites/test-suites.routes')
                    .then(m => m.TEST_SUITES_ROUTES),
              },
              {
                path: 'cases',
                canActivate: [projectViewGuard],
                loadChildren: () =>
                  import('../test-cases/cases.routes').then(m => m.TEST_CASES_ROUTES),
              },
            ],
          },
          {
            path: 'runs',
            loadChildren: () =>
              import('../test-runs/test-runs.routes').then(m => m.TEST_RUN_ROUTES),
          },
          {
            path: 'bugs',
            canActivate: [projectViewGuard],
            loadChildren: () =>
              import('../bug-reports/bug-reports.routes')
                .then(m => m.BUG_REPORTS_ROUTES),
          },
        ],
      },
    ],
  },
];
