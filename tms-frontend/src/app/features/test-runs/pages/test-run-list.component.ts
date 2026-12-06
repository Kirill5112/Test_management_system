import { Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialogModule } from '@angular/material/dialog';
import { FormsModule } from '@angular/forms';
import { TestRun, TestRunStatus, TEST_RUN_STATUSES } from '../../../core/models/test-run.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestRunActions } from '../store/test-run.actions';
import { selectAllTestRuns } from '../store/test-run.reducer';
import {
  selectTestRunLoading,
  selectTestRunTotal,
} from '../store/test-run.selectors';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';

@Component({
  selector: 'app-test-run-list',
  standalone: true,
  imports: [
    AsyncPipe, DatePipe, RouterLink, FormsModule,
    MatTableModule, MatPaginatorModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatChipsModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatDialogModule,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    <div class="header">
      <h1>Test Runs</h1>
      @if (canManage()) {
        <button mat-flat-button color="primary" routerLink="new">
          <mat-icon>add</mat-icon>
          New test run
        </button>
      }
    </div>

    @if (!canWrite()) {
      <p class="notice">
        Project is <strong>ARCHIVED</strong> — write operations are disabled.
      </p>
    }

    <div class="filters">
      <mat-form-field>
        <mat-label>Status</mat-label>
        <mat-select [(ngModel)]="status">
          <mat-option [value]="null">— all —</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{ s }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <button mat-stroked-button (click)="applyFilters()">
        <mat-icon>filter_alt</mat-icon>
        Apply
      </button>
    </div>

    @if (loading$ | async) {
      <app-list-skeleton [rows]="12" />
    }

    <table mat-table [dataSource]="(runs$ | async) ?? []" class="mat-elevation-z2">
      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let r">
          <a [routerLink]="[r.id]">{{ r.name }}</a>
        </td>
      </ng-container>
      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let r">
          <span [class]="chipClass(r.status)">{{ r.status }}</span>
        </td>
      </ng-container>
      <ng-container matColumnDef="environment">
        <th mat-header-cell *matHeaderCellDef>Env</th>
        <td mat-cell *matCellDef="let r">{{ r.environment ?? '—' }}</td>
      </ng-container>
      <ng-container matColumnDef="createdAt">
        <th mat-header-cell *matHeaderCellDef>Created</th>
        <td mat-cell *matCellDef="let r">{{ r.createdAt | date: 'short' }}</td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let r">
          @if (canManage()) {
            @if (r.status === 'CREATED') {
              <button mat-icon-button title="Start" (click)="start(r)">
                <mat-icon>play_arrow</mat-icon>
              </button>
              <a mat-icon-button title="Edit" [routerLink]="[r.id, 'edit']">
                <mat-icon>edit</mat-icon>
              </a>
              <button mat-icon-button title="Delete" (click)="remove(r)">
                <mat-icon>delete</mat-icon>
              </button>
            }
            @if (r.status === 'IN_PROGRESS') {
              <button mat-icon-button title="Complete" (click)="complete(r)">
                <mat-icon>check</mat-icon>
              </button>
            }
            @if (r.status === 'CREATED' || r.status === 'IN_PROGRESS') {
              <button mat-icon-button title="Abort" (click)="abort(r)">
                <mat-icon>stop</mat-icon>
              </button>
            }
          }
          <a mat-icon-button title="Results" [routerLink]="[r.id, 'results']">
            <mat-icon>check_circle</mat-icon>
          </a>
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

    @if (!(loading$ | async) && ((runs$ | async)?.length ?? 0) === 0) {
      <app-empty-state
        icon="play_circle"
        title="No test runs yet"
        hint="Create a run to record test results for this project.">
        @if (canManage()) {
          <button mat-flat-button color="primary" [routerLink]="['new']">
            <mat-icon>add</mat-icon> New run
          </button>
        }
      </app-empty-state>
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

    .filters {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 16px;
    }

    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }

    table {
      width: 100%;
    }
  `],
})
export class TestRunListComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly context = inject(ProjectContextStore);
  private readonly confirmService = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  readonly runs$ = this.store.select(selectAllTestRuns);
  readonly loading$ = this.store.select(selectTestRunLoading);
  readonly total$ = this.store.select(selectTestRunTotal);
  readonly cols = ['name', 'status', 'environment', 'createdAt', 'actions'];
  readonly statuses = TEST_RUN_STATUSES;

  readonly canWrite = this.context.canWrite;
  readonly chipClass = chipClass;
  /** Права на действия с прогонами: членство в проекте + проект ACTIVE. */
  readonly canManage = computed(
    () => this.context.canManageRuns() && this.context.canWrite(),
  );

  status: TestRunStatus | null = null;
  pageSize = 20;

  ngOnInit(): void {
    this.load(0, this.pageSize);
  }

  applyFilters(): void {
    this.load(0, this.pageSize);
  }

  onPage(e: PageEvent): void {
    this.pageSize = e.pageSize;
    this.load(e.pageIndex, e.pageSize);
  }

  start(r: TestRun): void {
    this.store.dispatch(TestRunActions.start({ id: r.id }));
  }

  complete(r: TestRun): void {
    this.store.dispatch(TestRunActions.complete({ id: r.id }));
  }

  abort(r: TestRun): void {
    this.store.dispatch(TestRunActions.abort({ id: r.id }));
  }

  remove(r: TestRun): void {
    this.confirmService
      .confirm({
        title: 'Delete test run',
        message: `Delete test run "${r.name}"?`,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(TestRunActions.delete({ id: r.id }));
        }
      });
  }

  private load(page: number, size: number): void {
    const projectId = this.context.projectId();
    if (!projectId) return;

    this.store.dispatch(TestRunActions.loadMany({
      projectId,
      status: this.status ?? undefined,
      page,
      size,
      sort: 'createdAt,desc',
    }));
  }
}
