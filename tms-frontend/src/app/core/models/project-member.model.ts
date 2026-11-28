/** Роль внутри проекта — основа capabilities (`ProjectContextStore`). */
export type ProjectRole = 'MANAGER' | 'TESTER' | 'DEVELOPER';

/**
 * Участник проекта. Ключ составной (`projectId + userId`), поля `id` нет.
 * Ответ API не содержит username/email (гэп Б-3).
 */
export interface ProjectMember {
  projectId: string;
  userId: string;
  roleInProject: ProjectRole;
}
