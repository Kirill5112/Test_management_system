import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { User } from '../../../core/models/user.model';
import { UsersActions } from '../store/users.actions';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import {
  selectAllUsers,
  selectUsersLoading,
  selectUsersTotal,
} from '../store/users.selectors';
import { ChangePasswordDialogComponent } from './change-password-dialog.component';
import { ConfirmService } from '../../../shared/confirm/confirm.service';

@Component({
  selector: 'app-users-list',
  standalone: true,
  imports: [
    AsyncPipe, RouterLink,
    MatTableModule, MatPaginatorModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatChipsModule, MatDialogModule,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    <div class="header">
      <h1>Users</h1>
      <button mat-flat-button color="primary" routerLink="new">
        <mat-icon>person_add</mat-icon>
        New user
      </button>
    </div>

    @if (loading$ | async) {
      <app-list-skeleton [rows]="12" />
    }

    <table mat-table [dataSource]="(users$ | async) ?? []" class="mat-elevation-z2">
      <ng-container matColumnDef="username">
        <th mat-header-cell *matHeaderCellDef>Username</th>
        <td mat-cell *matCellDef="let u"><code>{{ u.username }}</code></td>
      </ng-container>

      <ng-container matColumnDef="email">
        <th mat-header-cell *matHeaderCellDef>Email</th>
        <td mat-cell *matCellDef="let u">{{ u.email }}</td>
      </ng-container>

      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let u">{{ fullName(u) }}</td>
      </ng-container>

      <ng-container matColumnDef="role">
        <th mat-header-cell *matHeaderCellDef>Role</th>
        <td mat-cell *matCellDef="let u">{{ u.role }}</td>
      </ng-container>

      <ng-container matColumnDef="active">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let u">
          <mat-chip [highlighted]="u.active">{{ u.active ? 'ACTIVE' : 'INACTIVE' }}</mat-chip>
        </td>
      </ng-container>

      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let u">
          <a mat-icon-button title="Edit" [routerLink]="[u.id, 'edit']">
            <mat-icon>edit</mat-icon>
          </a>
          <button mat-icon-button title="Change password" (click)="changePassword(u)">
            <mat-icon>password</mat-icon>
          </button>
          @if (u.active) {
            <button mat-icon-button title="Deactivate" (click)="deactivate(u)">
              <mat-icon>person_off</mat-icon>
            </button>
          }
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

    @if (!(loading$ | async) && ((users$ | async)?.length ?? 0) === 0) {
      <app-empty-state
        icon="people"
        title="No users yet"
        hint="Create user accounts so they can be added to projects and assigned work." />
    }

    <mat-paginator
      [length]="(total$ | async) ?? 0"
      [pageSize]="pageSize"
      [pageSizeOptions]="[10, 20, 50]"
      (page)="onPage($event)" />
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

    table {
      width: 100%;
    }
  `],
})
export class UsersListComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly dialog = inject(MatDialog);
  private readonly confirmService = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  readonly users$ = this.store.select(selectAllUsers);
  readonly loading$ = this.store.select(selectUsersLoading);
  readonly total$ = this.store.select(selectUsersTotal);
  readonly cols = ['username', 'email', 'name', 'role', 'active', 'actions'];

  pageSize = 20;

  ngOnInit(): void {
    this.load(0, this.pageSize);
  }

  fullName(u: User): string {
    const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
    return name || '—';
  }

  onPage(e: PageEvent): void {
    this.pageSize = e.pageSize;
    this.load(e.pageIndex, e.pageSize);
  }

  changePassword(u: User): void {
    this.dialog.open<ChangePasswordDialogComponent, { user: User }, boolean>(
      ChangePasswordDialogComponent,
      { width: '420px', maxWidth: '90vw', data: { user: u } },
    );
  }

  deactivate(u: User): void {
    this.confirmService
      .confirm({
        title: 'Deactivate user',
        message: `Deactivate user "${u.username}"?`,
        confirmLabel: 'Deactivate',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(UsersActions.deactivate({ id: u.id }));
        }
      });
  }

  private load(page: number, size: number): void {
    this.store.dispatch(UsersActions.loadList({ page, size, sort: 'createdAt,desc' }));
  }
}
