/** Глобальная роль пользователя. В правах проекта не участвует (см. ProjectRole). */
export type UserRole = 'ADMIN' | 'MANAGER' | 'TESTER' | 'DEVELOPER';

export const USER_ROLES: UserRole[] = ['ADMIN', 'MANAGER', 'TESTER', 'DEVELOPER'];

export interface User {
  id: string;
  username: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserCreateRequest {
  username: string;
  email: string;
  password: string;
  firstName?: string | null;
  lastName?: string | null;
  role: UserRole;
  active?: boolean;
}

/** Пароль меняется отдельным эндпоинтом (`PATCH /users/{id}/password`). */
export interface UserUpdateRequest {
  username: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  role: UserRole;
  active: boolean;
}

export interface ChangePasswordRequest {
  password: string;
}

/** Валидация `username` на бэкенде: 3–50 символов, `^[a-zA-Z0-9_.-]+$`. */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
