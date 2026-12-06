import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: MainLayoutComponent,
    children: [
      { path: '', redirectTo: 'projects', pathMatch: 'full' },
      {
        path: 'projects',
        title: 'Projects',
        loadChildren: () =>
          import('./features/projects/projects.routes').then(m => m.PROJECTS_ROUTES),
      },
      {
        path: 'administration',
        title: 'Users',
        loadChildren: () =>
          import('./features/users/users.routes').then(m => m.USERS_ROUTES),
      },
      {
        path: 'forbidden',
        title: 'Forbidden',
        loadComponent: () =>
          import('./core/pages/forbidden.component').then(m => m.ForbiddenComponent),
      },
      {
        path: 'not-found',
        title: 'Not found',
        loadComponent: () =>
          import('./core/pages/not-found.component').then(m => m.NotFoundComponent),
      },
      { path: '**', redirectTo: 'not-found' },
    ],
  },
];
