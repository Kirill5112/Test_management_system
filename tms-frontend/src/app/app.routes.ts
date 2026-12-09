import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';
import { adminGuard, authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  // Вне layout: у неаутентифицированного нет сайдбара/тулбара.
  // Объявлены до `''` — иначе `**` внутри layout'а их перехватит.
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () =>
      import('./features/auth/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Register',
    loadComponent: () =>
      import('./features/auth/register.component').then(m => m.RegisterComponent),
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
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
        canActivate: [adminGuard],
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
