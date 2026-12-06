import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged } from 'rxjs';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { CurrentUserService } from '../../../core/auth/current-user.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import {
  BUG_SEVERITIES, BUG_STATUSES, BugSeverity, BugStatus,
} from '../../../core/models/bug-report.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { ProjectMemberPickerComponent } from '../../../shared/pickers/project-member-picker/project-member-picker.component';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';
import { BugReportActions } from '../store/bug-report.actions';
import {
  selectAllBugReports, selectBugReportsLoading, selectBugReportsTotal,
} from '../store/bug-report.selectors';

const DEFAULT_SORT = 'createdAt,desc';

/** Состояние списка целиком живёт в query params — экран переживает F5 и «Назад». */
interface BugListView {
  status: BugStatus | null;
  severity: BugSeverity | null;
  assigneeId: string | null;
  mine: boolean;
  sort: string;
  page: number;
  size: number;
}

const DEFAULT_VIEW: BugListView = {
  status: null, severity: null, assigneeId: null, mine: false,
  sort: DEFAULT_SORT, page: 0, size: 20,
};

@Component({
  selector: 'app-bug-list',
  standalone: true,
  imports: [
    AsyncPipe, DatePipe, FormsModule, RouterLink, MatTableModule, MatSortModule, MatPaginatorModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatChipsModule,
    MatFormFieldModule, MatSelectModule, MatCheckboxModule,
    ProjectMemberPickerComponent,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    <div class="page-header">
      <h1 class="page-title">Bug Reports</h1>
      @if (canEdit()) {
        <a mat-flat-button color="primary" [routerLink]="['/projects', projectId(), 'bugs', 'new']">
          <mat-icon>add</mat-icon>
          New bug
        </a>
      }
    </div>

    @if (!canWrite()) {
      <p class="notice">Project is <strong>ARCHIVED</strong> — bugs are read-only.</p>
    }

    <div class="filters">
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Status</mat-label>
        <mat-select [value]="view().status" (valueChange)="patch({ status: $event || null })">
          <mat-option [value]="null">All</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{ s }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Severity</mat-label>
        <mat-select [value]="view().severity" (valueChange)="patch({ severity: $event || null })">
          <mat-option [value]="null">All</mat-option>
          @for (s of severities; track s) {
            <mat-option [value]="s">{{ s }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <app-project-member-picker
        class="assignee-filter"
        label="Assignee"
        [projectId]="projectId() ?? ''"
        [ngModel]="view().assigneeId"
        (ngModelChange)="patch({ assigneeId: $event || null })" />

      <mat-checkbox [checked]="view().mine" (change)="patch({ mine: $event.checked })">
        Only reported by me
      </mat-checkbox>

      @if (hasFilters()) {
        <button mat-stroked-button (click)="resetFilters()">
          <mat-icon>filter_alt_off</mat-icon>
          Reset
        </button>
      }
    </div>

    @if (loading$ | async) {
      <app-list-skeleton [rows]="12" />
    }

    <table
      mat-table
      matSort
      [matSortActive]="sortActive()"
      [matSortDirection]="sortDirection()"
      [matSortDisableClear]="false"
      (matSortChange)="onSortChange($event)"
      [dataSource]="(bugs$ | async) ?? []"
      class="mat-elevation-z2">

      <ng-container matColumnDef="title">
        <th mat-header-cell mat-sort-header *matHeaderCellDef>Title</th>
        <td mat-cell *matCellDef="let b">
          <a [routerLink]="['/projects', projectId(), 'bugs', b.id]">{{ b.title }}</a>
        </td>
      </ng-container>

      <ng-container matColumnDef="status">
        <th mat-header-cell mat-sort-header *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let b">
          <span [class]="chipClass(b.status)">{{ b.status }}</span>
        </td>
      </ng-container>

      <ng-container matColumnDef="severity">
        <th mat-header-cell mat-sort-header *matHeaderCellDef>Severity</th>
        <td mat-cell *matCellDef="let b">
          <span [class]="chipClass(b.severity)">{{ b.severity }}</span>
        </td>
      </ng-container>

      <ng-container matColumnDef="priority">
        <th mat-header-cell mat-sort-header *matHeaderCellDef>Priority</th>
        <td mat-cell *matCellDef="let b">{{ b.priority }}</td>
      </ng-container>

      <ng-container matColumnDef="assigneeId">
        <th mat-header-cell *matHeaderCellDef>Assignee</th>
        <td mat-cell *matCellDef="let b">{{ directory.displayName(b.assigneeId) }}</td>
      </ng-container>

      <ng-container matColumnDef="reporterId">
        <th mat-header-cell *matHeaderCellDef>Reporter</th>
        <td mat-cell *matCellDef="let b">{{ directory.displayName(b.reporterId) }}</td>
      </ng-container>

      <ng-container matColumnDef="createdAt">
        <th mat-header-cell mat-sort-header *matHeaderCellDef>Created</th>
        <td mat-cell *matCellDef="let b">{{ b.createdAt | date: 'mediumDate' }}</td>
      </ng-container>

      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let b">
          @if (canEdit()) {
            <a
              mat-icon-button
              title="Edit"
              [routerLink]="['/projects', projectId(), 'bugs', b.id, 'edit']">
              <mat-icon>edit</mat-icon>
            </a>
          } @else {
            <span class="muted">—</span>
          }
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

    @if (!(loading$ | async) && ((bugs$ | async)?.length ?? 0) === 0) {
      <app-empty-state
        [icon]="hasFilters() ? 'filter_alt_off' : 'bug_report'"
        [title]="hasFilters() ? 'No bugs match the current filters.' : 'No bugs reported yet.'"
        [hint]="hasFilters() ? 'Try adjusting or resetting the filters.' : 'Click \\'Report bug\\' on a failed test result to create the first one.'" />
    }

    <mat-paginator
      [length]="(total$ | async) ?? 0"
      [pageIndex]="view().page"
      [pageSize]="view().size"
      [pageSizeOptions]="[10, 20, 50]"
      (page)="onPage($event)" />
  `,
  styles: [`
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }

    .filters mat-form-field { min-width: 160px; }
    .assignee-filter { width: 260px; }

    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }

    .empty { margin: 16px 0; }
    table { width: 100%; }
  `],
})
export class BugListComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly currentUser = inject(CurrentUserService);
  readonly directory = inject(UserDirectoryService);

  private readonly context = inject(ProjectContextStore);

  readonly bugs$ = this.store.select(selectAllBugReports);
  readonly loading$ = this.store.select(selectBugReportsLoading);
  readonly total$ = this.store.select(selectBugReportsTotal);

  readonly statuses = BUG_STATUSES;
  readonly severities = BUG_SEVERITIES;
  readonly cols = [
    'title', 'status', 'severity', 'priority', 'assigneeId', 'reporterId', 'createdAt', 'actions',
  ];

  readonly projectId = this.context.projectId;
  readonly canWrite = this.context.canWrite;
  readonly chipClass = chipClass;
  readonly view = signal<BugListView>(DEFAULT_VIEW);

  readonly canEdit = () => this.context.canManageBugs() && this.context.canWrite();
  readonly hasFilters = () => {
    const v = this.view();
    return v.status !== null || v.severity !== null || v.assigneeId !== null || v.mine;
  };
  readonly sortActive = () => this.view().sort.split(',')[0];
  readonly sortDirection = () => (this.view().sort.split(',')[1] ?? 'desc') as SortDirection;

  ngOnInit(): void {
    // URL — единственный источник истины: любое состояние списка приходит из
    // query params, а изменения только навигацией (`patch`). Это даёт deep link,
    // F5 и кнопку «Назад» без отдельного состояния в компоненте.
    this.route.queryParamMap
      .pipe(
        distinctUntilChanged((a, b) => this.key(a) === this.key(b)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((pm) => {
        const view = this.parse(pm);
        this.view.set(view);
        this.load(view);
      });

    this.bugs$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((bugs) =>
        this.directory.resolve(bugs.flatMap(b => [b.assigneeId, b.reporterId])));
  }

  onPage(e: PageEvent): void {
    this.patch({ page: e.pageIndex, size: e.pageSize });
  }

  onSortChange(e: Sort): void {
    this.patch({ sort: e.direction ? `${e.active},${e.direction}` : DEFAULT_SORT });
  }

  /** Любое изменение состояния — навигация с заменой записи в истории. */
  patch(partial: Partial<BugListView>): void {
    const next: BugListView = { ...this.view(), ...partial };
    if (partial.page === undefined) next.page = 0;

    this.router.navigate(
      ['/projects', this.projectId(), 'bugs'],
      { queryParams: this.toParams(next), replaceUrl: true },
    );
  }

  resetFilters(): void {
    this.patch({ status: null, severity: null, assigneeId: null, mine: false });
  }

  private load(v: BugListView): void {
    const projectId = this.projectId();
    if (!projectId) return;

    this.store.dispatch(BugReportActions.loadMany({
      projectId,
      status: v.status ?? undefined,
      severity: v.severity ?? undefined,
      assigneeId: v.assigneeId ?? undefined,
      reporterId: v.mine ? this.currentUser.userId() : undefined,
      page: v.page,
      size: v.size,
      sort: v.sort,
    }));
  }

  private parse(pm: ParamMap): BugListView {
    return {
      status: (pm.get('status') as BugStatus) || null,
      severity: (pm.get('severity') as BugSeverity) || null,
      assigneeId: pm.get('assignee'),
      mine: pm.get('mine') === 'true',
      sort: pm.get('sort') ?? DEFAULT_SORT,
      page: Number(pm.get('page') ?? 0),
      size: Number(pm.get('size') ?? DEFAULT_VIEW.size),
    };
  }

  /** Пустые значения в URL не попадают — чистый адрес без `status=All&page=0`. */
  private toParams(v: BugListView): Record<string, string | boolean> {
    const params: Record<string, string | boolean> = {};
    if (v.status) params['status'] = v.status;
    if (v.severity) params['severity'] = v.severity;
    if (v.assigneeId) params['assignee'] = v.assigneeId;
    if (v.mine) params['mine'] = true;
    if (v.sort !== DEFAULT_SORT) params['sort'] = v.sort;
    if (v.page > 0) params['page'] = String(v.page);
    if (v.size !== DEFAULT_VIEW.size) params['size'] = String(v.size);
    return params;
  }

  private key(pm: ParamMap): string {
    return JSON.stringify(this.toParams(this.parse(pm)));
  }
}
