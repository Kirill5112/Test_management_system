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
 * `myMembership` — реальный `GET /project-members/{projectId}/{userId}`;
 * сервер дополнительно проверяет членство на каждом запросе (волна 5).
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

  /** owner | MANAGER | TESTER — пишут в репозиторий, прогоны и результаты. */
  private readonly managerOrTester = computed(
    () => this.isOwner() || this.role() === 'MANAGER' || this.role() === 'TESTER',
  );

  readonly canViewProject = computed(() => this.isMember());
  /** Просмотр списка участников доступен любому участнику проекта. */
  readonly canViewMembers = computed(() => this.isMember());
  /** Добавить/сменить роль/удалить — только owner или MANAGER проекта. */
  readonly canManageMembers = computed(() => this.isOwner() || this.role() === 'MANAGER');
  readonly canEditProject = computed(() => this.isOwner() || this.role() === 'MANAGER');
  /** Наборы и кейсы: DEVELOPER — read-only. */
  readonly canManageRepository = this.managerOrTester;
  /** Создание/ведение прогонов: DEVELOPER — read-only. */
  readonly canManageRuns = this.managerOrTester;
  /** Заполнение результатов: DEVELOPER — read-only. */
  readonly canExecuteResults = this.managerOrTester;
  /** Баги заводят и ведут все участники, включая DEVELOPER. */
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
   * 404 (не участник — например, старый проект без строки owner'а) глотается:
   * membership = null, навигацию не блокирует.
   */
  async loadMembership(projectId: string): Promise<void> {
    try {
      const m = await firstValueFrom(
        this.memberApi.get(projectId, this.currentUser.userId()),
      );
      this._myMembership.set(m);
    } catch {
      // 404 — пользователь не участник.
      this._myMembership.set(null);
    }
  }

  reset(): void {
    this._project.set(null);
    this._myMembership.set(null);
  }
}
