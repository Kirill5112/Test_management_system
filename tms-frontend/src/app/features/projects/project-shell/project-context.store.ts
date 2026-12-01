import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentUserService } from '../../../core/auth/current-user.service';
import { ProjectMemberService } from '../../../core/api/project-member.service';
import { Project } from '../../../core/models/project.model';
import { ProjectMember, ProjectRole } from '../../../core/models/project-member.model';

/**
 * Контекст открытого проекта (route-scoped, живёт на маршруте `:projectId`).
 *
 * Единственное место, где живут правила доступа. Шаблоны спрашивают только
 * `can*()` и никогда не сравнивают роли самостоятельно.
 *
 * Волна 1: `myMembership` заполняется реальным `GET /project-members/{projectId}/{userId}`.
 * Волна 5: меняется только источник `myMembership` (claims JWT), сами
 * computed-сигналы и шаблоны остаются прежними.
 */
@Injectable()
export class ProjectContextStore {
  private readonly currentUser = inject(CurrentUserService);
  private readonly memberApi = inject(ProjectMemberService);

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
  /** Просмотр списка участников доступен любому участнику проекта. */
  readonly canViewMembers = computed(() => this.isMember());
  /** Добавить/сменить роль/удалить — только owner или MANAGER проекта. */
  readonly canManageMembers = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canEditProject = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canManageRepository = computed(() => this.isMember());
  readonly canManageRuns = computed(() => this.isMember());
  readonly canExecuteResults = computed(() => this.isMember());
  readonly canManageBugs = computed(() => this.isMember());

  /** Архивный проект — read-only: write-операции требуют `ACTIVE`. */
  readonly canWrite = computed(() => this._project()?.status === 'ACTIVE');

  /**
   * Сохраняет проект. Membership НЕ заполняется — его подгружает
   * `loadMembership` отдельным запросом (см. guard).
   */
  setProject(project: Project): void {
    this._project.set(project);
  }

  /**
   * Загружает членство текущего пользователя в проекте.
   * 404 (owner без записи в `project_members` — Б-5) глотается: membership = null.
   * Ошибку не блокирует навигацию.
   */
  async loadMembership(projectId: string): Promise<void> {
    try {
      const m = await firstValueFrom(
        this.memberApi.get(projectId, this.currentUser.userId()),
      );
      this._myMembership.set(m);
    } catch {
      // 404 — пользователь не участник (или owner без записи, Б-5).
      this._myMembership.set(null);
    }
  }

  reset(): void {
    this._project.set(null);
    this._myMembership.set(null);
  }
}
