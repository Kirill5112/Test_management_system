import { createFeatureSelector, createSelector } from '@ngrx/store';
import { usersAdapter, UsersState } from './users.reducer';

export const selectUsersState = createFeatureSelector<UsersState>('users');

export const {
  selectAll: selectAllUsers,
  selectEntities: selectUserEntities,
  selectTotal: selectUsersTotal,
} = usersAdapter.getSelectors(selectUsersState);

export const selectUsersLoading = createSelector(selectUsersState, s => s.loading);
export const selectUsersSaving = createSelector(selectUsersState, s => s.saving);
export const selectUsersError = createSelector(selectUsersState, s => s.error);
export const selectUsersPage = createSelector(selectUsersState, s => s.page);
export const selectUsersPageSize = createSelector(selectUsersState, s => s.size);
