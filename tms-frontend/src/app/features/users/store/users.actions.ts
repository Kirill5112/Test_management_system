import { createActionGroup, props } from '@ngrx/store';
import { SpringPage } from '../../../core/models/page.model';
import {
  ChangePasswordRequest, User, UserCreateRequest, UserUpdateRequest,
} from '../../../core/models/user.model';

export const UsersActions = createActionGroup({
  source: 'Users',
  events: {
    'Load List': props<{ page: number; size: number; sort?: string }>(),
    'Load List Success': props<{ page: SpringPage<User> }>(),
    'Load List Failure': props<{ error: string }>(),

    'Create': props<{ body: UserCreateRequest }>(),
    'Create Success': props<{ user: User }>(),
    'Create Failure': props<{ error: string }>(),

    'Update': props<{ id: string; body: UserUpdateRequest }>(),
    'Update Success': props<{ user: User }>(),
    'Update Failure': props<{ error: string }>(),

    'Deactivate': props<{ id: string }>(),
    'Deactivate Success': props<{ id: string }>(),
    'Deactivate Failure': props<{ error: string }>(),

    'Change Password': props<{ id: string; body: ChangePasswordRequest }>(),
    'Change Password Success': props<{ id: string }>(),
    'Change Password Failure': props<{ error: string }>(),
  },
});
