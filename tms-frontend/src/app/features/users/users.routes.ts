import { Routes } from '@angular/router';
import { provideState } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { usersReducer } from './store/users.reducer';
import { usersEffects } from './store/users.effects';

/** Монтируется в `app.routes.ts` как `/administration` → `/administration/users`. */
export const USERS_ROUTES: Routes = [
  {
    path: 'users',
    providers: [
      provideState({ name: 'users', reducer: usersReducer }),
      provideEffects(usersEffects),
    ],
    children: [
      {
        path: '',
        title: 'Users',
        loadComponent: () =>
          import('./pages/users-list.component').then(m => m.UsersListComponent),
      },
      {
        path: 'new',
        title: 'New user',
        loadComponent: () =>
          import('./pages/users-form.component').then(m => m.UsersFormComponent),
      },
      {
        path: ':userId/edit',
        title: 'Edit user',
        loadComponent: () =>
          import('./pages/users-form.component').then(m => m.UsersFormComponent),
      },
    ],
  },
];
