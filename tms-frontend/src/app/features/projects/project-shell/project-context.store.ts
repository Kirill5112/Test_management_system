import { Injectable, computed, inject, signal } from '@angular/core';
import { CurrentUserService } from '../../../core/auth/current-user.service';
import { Project } from '../../../core/models/project.model';
import { ProjectMember, ProjectRole } from '../../../core/models/project-member.model';

/**
 * Контекст открытого проекта (route-scoped, живёт на маршруте `:projectId`).
 *
 * Единственное место, где живут правила доступа. Шаблоны спрашивают только
 * `can*()` и никогда не сравнивают роли самостоятельно.
 *
 * Волна 0: `myMembership` — заглушка «текущий пользователь = MANAGER проекта».
 * Волна 5: меняется только заполнение `myMembership` (ответ сервера/claims),
 * сами computed-сигналы и шаблоны остаются прежними.
 */
@Injectable()
export class ProjectContextStore {
  private readonly currentUser = inject(CurrentUserService);

  private readonly _project = signal<Project | null>(null);
  private readonly _myMembership = signal<ProjectMember | null>(null);

  readonly project = this._project.asReadonly();
  readonly myMembership = this._myMembership.asReadonly();
  readonly projectId = computed(() => this._project()?.id ?? null);

  readonly isOwner = computed(() => {
    const project = this._project();
    return !!project && project.ownerId === this.currentUser.userId();
  });

  readonly role = computed<ProjectRole | null>(
    () => this._myMembership()?.roleInProject ?? null,
  );

  readonly isMember = computed(() => this.isOwner() || this.role() !== null);

  // --- capabilities -------------------------------------------------------

  readonly canViewProject = computed(() => this.isMember());
  readonly canManageMembers = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canEditProject = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canManageRepository = computed(() => this.isMember());
  readonly canManageRuns = computed(() => this.isMember());
  readonly canExecuteResults = computed(() => this.isMember());
  readonly canManageBugs = computed(() => this.isMember());

  /** Архивный проект — read-only: write-операции требуют `ACTIVE`. */
  readonly canWrite = computed(() => this._project()?.status === 'ACTIVE');

  setProject(project: Project): void {
    this._project.set(project);

    // TODO(волна 1): заменить на GET /project-members/{projectId}/{currentUserId}.
    this._myMembership.set({
      projectId: project.id,
      userId: this.currentUser.userId(),
      roleInProject: 'MANAGER',
    });
  }

  reset(): void {
    this._project.set(null);
    this._myMembership.set(null);
  }
}
