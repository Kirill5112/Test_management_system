/** Глобальная роль пользователя. В правах проекта не участвует (см. ProjectRole). */
export type UserRole = 'ADMIN' | 'MANAGER' | 'TESTER' | 'DEVELOPER';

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
