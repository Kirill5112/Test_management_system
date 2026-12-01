import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { projectsReducer } from './store/projects.reducer';
import { projectsEffects } from './store/projects.effects';
import { ProjectContextStore } from './project-shell/project-context.store';
import { projectContextGuard, projectEditGuard, projectMembersGuard } from './project-shell/project-context.guard';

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
        loadComponent: () =>
          import('./pages/project-list.component').then(m => m.ProjectListComponent),
      },
      {
        path: 'new',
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
            loadComponent: () =>
              import('./pages/project-overview.component').then(m => m.ProjectOverviewComponent),
          },
          {
            path: 'settings',
            canActivate: [projectEditGuard],
            loadComponent: () =>
              import('./pages/project-settings.component').then(m => m.ProjectSettingsComponent),
          },
          {
            path: 'members',
            canActivate: [projectMembersGuard],
            loadChildren: () =>
              import('../project-members/project-members.routes')
                .then(m => m.PROJECT_MEMBERS_ROUTES),
          },
          {
            path: 'runs',
            loadChildren: () =>
              import('../test-runs/test-runs.routes').then(m => m.TEST_RUN_ROUTES),
          },
        ],
      },
    ],
  },
];
