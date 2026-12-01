import { createEntityAdapter, EntityState } from '@ngrx/entity';
import { createReducer, on } from '@ngrx/store';
import { User } from '../../../core/models/user.model';
import { UsersActions } from './users.actions';

export interface UsersState extends EntityState<User> {
  totalElements: number;
  /** 0-based номер страницы (`SpringPage.number`). */
  page: number;
  size: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export const usersAdapter = createEntityAdapter<User>();

const initialState: UsersState = usersAdapter.getInitialState({
  totalElements: 0,
  page: 0,
  size: 20,
  loading: false,
  saving: false,
  error: null,
});

export const usersReducer = createReducer(
  initialState,

  on(UsersActions.loadList, (s, { page, size }) => ({
    ...s, loading: true, error: null, page, size,
  })),
  // `/users` — сырой Spring `Page` (number-стиль), поэтому `page.number`.
  on(UsersActions.loadListSuccess, (s, { page }) =>
    usersAdapter.setAll(page.content, {
      ...s,
      totalElements: page.totalElements,
      page: page.number,
      size: page.size,
      loading: false,
    })),
  on(UsersActions.loadListFailure, (s, { error }) => ({ ...s, loading: false, error })),

  on(UsersActions.create, UsersActions.update, UsersActions.deactivate,
    UsersActions.changePassword,
    (s) => ({ ...s, saving: true, error: null })),

  on(UsersActions.createSuccess, (s, { user }) =>
    usersAdapter.upsertOne(user, {
      ...s,
      saving: false,
      totalElements: s.entities[user.id] ? s.totalElements : s.totalElements + 1,
    })),
  on(UsersActions.updateSuccess, (s, { user }) =>
    usersAdapter.updateOne({ id: user.id, changes: user }, { ...s, saving: false })),

  // `DELETE /users/{id}` — деактивация: строка остаётся в списке.
  on(UsersActions.deactivateSuccess, (s, { id }) =>
    usersAdapter.updateOne({ id, changes: { active: false } }, { ...s, saving: false })),

  on(UsersActions.changePasswordSuccess, (s) => ({ ...s, saving: false })),

  on(UsersActions.createFailure, UsersActions.updateFailure,
    UsersActions.deactivateFailure, UsersActions.changePasswordFailure,
    (s, { error }) => ({ ...s, saving: false, error })),
);
