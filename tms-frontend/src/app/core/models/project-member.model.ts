/** Роль внутри проекта — основа capabilities (`ProjectContextStore`). */
export type ProjectRole = 'MANAGER' | 'TESTER' | 'DEVELOPER';

export const PROJECT_ROLES: ProjectRole[] = ['MANAGER', 'TESTER', 'DEVELOPER'];

/**
 * Участник проекта. Ключ составной (`projectId + userId`), поля `id` нет.
 * Ответ API не содержит username/email (гэп Б-3).
 */
export interface ProjectMember {
  projectId: string;
  userId: string;
  roleInProject: ProjectRole;
}

export interface ProjectMemberCreateRequest {
  projectId: string;
  userId: string;
  roleInProject: ProjectRole;
}

/**
 * Ввод формы добавления: `projectId` — из контекста маршрута,
 * его подставляет `ProjectMemberService`.
 */
export type ProjectMemberCreateInput = Omit<ProjectMemberCreateRequest, 'projectId'>;

export interface ProjectMemberUpdateRequest {
  roleInProject: ProjectRole;
}
