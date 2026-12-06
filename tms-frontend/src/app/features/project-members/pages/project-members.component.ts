import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialogModule } from '@angular/material/dialog';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { UserService } from '../../../core/api/user.service';
import { User } from '../../../core/models/user.model';
import {
  PROJECT_ROLES, ProjectMember, ProjectRole,
} from '../../../core/models/project-member.model';
import { ProjectMemberActions } from '../store/project-member.actions';
import {
  selectAllProjectMembers,
  selectProjectMembersLoading,
  selectProjectMembersTotal,
} from '../store/project-member.selectors';
import { UserPickerComponent } from '../../../shared/pickers/user-picker/user-picker.component';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';

/** Участник с подставленным профилем (обход Б-3: в ответе API нет username/email). */
interface MemberRow extends ProjectMember {
  user: User | null;
}

@Component({
  selector: 'app-project-members',
  standalone: true,
  imports: [
    AsyncPipe, ReactiveFormsModule, UserPickerComponent,
    MatTableModule, MatPaginatorModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatSelectModule, MatChipsModule, MatDialogModule,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    <div class="header">
      <h1>Members</h1>
      @if (canManageMembers()) {
        <button mat-flat-button color="primary" (click)="openAddDialog()">
          <mat-icon>person_add</mat-icon>
          Add member
        </button>
      }
    </div>

    @if (loading$ | async) {
      <app-list-skeleton [rows]="12" />
    }

    <table mat-table [dataSource]="rows()" class="mat-elevation-z2">
      <ng-container matColumnDef="username">
        <th mat-header-cell *matHeaderCellDef>Username</th>
        <td mat-cell *matCellDef="let m"><code>{{ m.user?.username ?? m.userId }}</code></td>
      </ng-container>

      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let m">{{ fullName(m) }}</td>
      </ng-container>

      <ng-container matColumnDef="email">
        <th mat-header-cell *matHeaderCellDef>Email</th>
        <td mat-cell *matCellDef="let m">{{ m.user?.email ?? '—' }}</td>
      </ng-container>

      <ng-container matColumnDef="role">
        <th mat-header-cell *matHeaderCellDef>Role</th>
        <td mat-cell *matCellDef="let m">
          @if (canManageMembers() && m.userId !== ownerId()) {
            <mat-form-field class="role-select" subscriptSizing="dynamic">
              <mat-select
                [value]="m.roleInProject"
                [disabled]="saving()"
                (selectionChange)="onRoleChange(m, $event.value)">
                @for (r of roles; track r) {
                  <mat-option [value]="r">{{ r }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          } @else {
            <mat-chip [highlighted]="m.userId === ownerId()">
              {{ m.userId === ownerId() ? 'OWNER' : m.roleInProject }}
            </mat-chip>
          }
        </td>
      </ng-container>

      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let m">
          @if (canManageMembers() && m.userId !== ownerId()) {
            <button mat-icon-button color="warn" title="Remove" (click)="onRemove(m)">
              <mat-icon>delete</mat-icon>
            </button>
          }
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

    @if (!(loading$ | async) && rows().length === 0) {
      <app-empty-state
        icon="group"
        title="No members yet"
        hint="Add users to this project so they can view and manage its testing artifacts." />
    }

    <mat-paginator
      [length]="(total$ | async) ?? 0"
      [pageSize]="pageSize"
      [pageSizeOptions]="[10, 20, 50]"
      (page)="onPage($event)" />

    @if (showAddDialog()) {
      <div class="dialog-backdrop" (click)="closeAddDialog()">
        <div class="dialog" (click)="$event.stopPropagation()">
          <h2>Add member</h2>
          <form [formGroup]="addForm" (ngSubmit)="submitAdd()" class="form">
            <app-user-picker
              formControlName="userId"
              label="Select user"
              [excludedUserIds]="existingMemberIds()" />

            <mat-form-field>
              <mat-label>Project role</mat-label>
              <mat-select formControlName="roleInProject">
                @for (r of roles; track r) {
                  <mat-option [value]="r">{{ r }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <div class="actions">
              <button mat-button type="button" (click)="closeAddDialog()">Cancel</button>
              <button
                mat-flat-button
                color="primary"
                type="submit"
                [disabled]="addForm.invalid || saving()">
                Add
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
  styles: [`
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }

    .empty {
      margin: 16px 0;
    }

    .role-select {
      margin: -14px 0;
    }

    table {
      width: 100%;
    }

    .dialog-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.32);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .dialog {
      background: #fff;
      padding: 24px;
      border-radius: 8px;
      min-width: 420px;
      max-width: 90vw;
      box-shadow: 0 11px 15px -7px rgba(0, 0, 0, 0.2);
    }

    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
  `],
})
export class ProjectMembersComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly context = inject(ProjectContextStore);
  private readonly userService = inject(UserService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly confirmService = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly members$ = this.store.select(selectAllProjectMembers);
  readonly loading$ = this.store.select(selectProjectMembersLoading);
  readonly total$ = this.store.select(selectProjectMembersTotal);

  readonly canManageMembers = this.context.canManageMembers;
  readonly ownerId = computed(() => this.context.project()?.ownerId ?? null);

  readonly cols = ['username', 'name', 'email', 'role', 'actions'];
  readonly roles = PROJECT_ROLES;

  readonly showAddDialog = signal(false);
  readonly saving = signal(false);

  /** Кэш профилей по userId — чтобы не дёргать `/users/{id}` повторно. */
  private readonly userCache = new Map<string, User>();
  readonly rows = signal<MemberRow[]>([]);
  readonly existingMemberIds = signal<string[]>([]);

  pageSize = 20;
  pageIndex = 0;

  readonly addForm = this.fb.nonNullable.group({
    userId: ['', [Validators.required]],
    roleInProject: ['TESTER' as ProjectRole, [Validators.required]],
  });

  constructor() {
    // TODO(Б-3): подстановка имён через GET /users/{id} — заменить на batch-lookup
    // или на username/email в ProjectMemberResponse.
    this.members$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((members) => this.enrich(members));

    this.actions$
      .pipe(ofType(ProjectMemberActions.createSuccess), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.saving.set(false);
        this.closeAddDialog();
        this.snackBar.open('Member added', 'OK', { duration: 3000 });
      });

    this.actions$
      .pipe(ofType(ProjectMemberActions.createFailure), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ error }) => {
        this.saving.set(false);
        const msg = error === 'PROJECT_MEMBER_ALREADY_EXISTS'
          ? 'This user is already a member of the project'
          : 'Failed to add member';
        this.snackBar.open(msg, 'OK', { duration: 4000 });
      });

    this.actions$
      .pipe(
        ofType(ProjectMemberActions.updateRoleSuccess, ProjectMemberActions.removeSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.saving.set(false));

    this.actions$
      .pipe(
        ofType(ProjectMemberActions.updateRoleFailure, ProjectMemberActions.removeFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.saving.set(false);
        this.snackBar.open('Operation failed', 'OK', { duration: 4000 });
      });
  }

  ngOnInit(): void {
    this.load(0, this.pageSize);
  }

  onPage(e: PageEvent): void {
    this.pageSize = e.pageSize;
    this.load(e.pageIndex, this.pageSize);
  }

  openAddDialog(): void {
    this.addForm.reset({ userId: '', roleInProject: 'TESTER' });
    this.showAddDialog.set(true);
  }

  closeAddDialog(): void {
    this.showAddDialog.set(false);
  }

  submitAdd(): void {
    const projectId = this.context.projectId();
    if (!projectId || this.addForm.invalid || this.saving()) return;

    const raw = this.addForm.getRawValue();
    this.saving.set(true);
    this.store.dispatch(ProjectMemberActions.create({
      projectId,
      request: { userId: raw.userId.trim(), roleInProject: raw.roleInProject },
    }));
  }

  onRoleChange(member: MemberRow, role: ProjectRole): void {
    const projectId = this.context.projectId();
    if (!projectId || this.saving()) return;

    this.saving.set(true);
    this.store.dispatch(ProjectMemberActions.updateRole({
      projectId,
      userId: member.userId,
      request: { roleInProject: role },
    }));
  }

  onRemove(member: MemberRow): void {
    const projectId = this.context.projectId();
    if (!projectId || this.saving()) return;

    const label = member.user?.username ?? member.userId;
    this.confirmService
      .confirm({
        title: 'Remove member',
        message: `Remove "${label}" from this project?`,
        confirmLabel: 'Remove',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.saving.set(true);
          this.store.dispatch(ProjectMemberActions.remove({ projectId, userId: member.userId }));
        }
      });
  }

  fullName(m: MemberRow): string {
    const name = [m.user?.firstName, m.user?.lastName].filter(Boolean).join(' ').trim();
    return name || '—';
  }

  private load(page: number, size: number): void {
    const projectId = this.context.projectId();
    if (!projectId) return;
    this.pageIndex = page;
    // Сортировка по составному ключу: поле сущности — `id.userId`.
    this.store.dispatch(ProjectMemberActions.loadMany({
      projectId, page, size, sort: 'id.userId,asc',
    }));
  }

  /** Подставляет профили из кэша; недостающие дозагружает по одному. */
  private enrich(members: ProjectMember[]): void {
    this.existingMemberIds.set(members.map((m) => m.userId));
    this.rows.set(members.map((m) => ({ ...m, user: this.userCache.get(m.userId) ?? null })));

    const missing = [...new Set(members.map((m) => m.userId))]
      .filter((id) => !this.userCache.has(id));

    for (const id of missing) {
      this.userService.getById(id).subscribe({
        next: (user) => {
          this.userCache.set(id, user);
          this.rows.update((rows) =>
            rows.map((r) => (r.userId === id ? { ...r, user } : r)));
        },
        // Пользователь мог быть удалён — оставляем userId как подпись.
        error: () => this.userCache.set(id, this.placeholder(id)),
      });
    }
  }

  private placeholder(id: string): User {
    return {
      id, username: id, email: '', firstName: null, lastName: null,
      role: 'TESTER', active: false, createdAt: '', updatedAt: '',
    };
  }
}
