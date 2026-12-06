import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take } from 'rxjs';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { TestRunService } from '../../../core/api/test-run.service';
import { RunSummaryService } from '../../../core/api/run-summary.service';
import { TestCaseDirectoryService } from '../../../core/api/test-case-directory.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { EMPTY_RUN_SUMMARY, RunSummary } from '../../../core/models/run-summary.model';
import { TestResult } from '../../../core/models/test-result.model';
import { TestRun } from '../../../core/models/test-run.model';
import { RunSummaryComponent } from '../../../shared/run-summary/run-summary.component';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestResultActions } from '../store/test-result.actions';
import {
  selectAllTestResults,
  selectTestResultsLoading,
  selectTestResultsTotal,
} from '../store/test-result.selectors';
import {
  TestResultDialogData,
  TestResultFormDialogComponent,
} from './test-result-form-dialog.component';

@Component({
  selector: 'app-test-result-list',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    RouterLink,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    MatDialogModule,
    RunSummaryComponent,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    @if (runId(); as runId) {
      <div class="page-header">
        <div>
          <h1 class="page-title">Test Results</h1>
          @if (testRun(); as run) {
            <div class="run">
              <span class="muted">Run:</span>
              <a [routerLink]="['/projects', projectId(), 'runs', runId]">{{ run.name }}</a>
              <span [class]="chipClass(run.status)">{{ run.status }}</span>
            </div>
          }
        </div>

        <div class="actions">
          @if (canEdit()) {
            <button mat-flat-button color="primary" (click)="addResult()">
              <mat-icon>add</mat-icon>
              Add result
            </button>
          }
          <a mat-stroked-button [routerLink]="['/projects', projectId(), 'runs', runId]">
            <mat-icon>arrow_back</mat-icon>
            To run
          </a>
        </div>
      </div>

      <app-run-summary [summary]="summary()" />

      @if (!canWrite()) {
        <p class="notice">
          Project is <strong>ARCHIVED</strong> — results are read-only.
        </p>
      } @else if (testRun(); as run) {
        @if (run.status !== 'IN_PROGRESS') {
          <p class="notice">
            Run is <strong>{{ run.status }}</strong> — results are read-only.
            Only an IN_PROGRESS run accepts changes.
          </p>
        }
      }

      @if (loading$ | async) {
        <app-list-skeleton [rows]="12" />
      }

      <table mat-table [dataSource]="(results$ | async) ?? []" class="mat-elevation-z2">
        <ng-container matColumnDef="testCaseId">
          <th mat-header-cell *matHeaderCellDef>Test case</th>
          <td mat-cell *matCellDef="let r">{{ caseTitle(r.testCaseId) }}</td>
        </ng-container>

        <ng-container matColumnDef="status">
          <th mat-header-cell *matHeaderCellDef>Status</th>
          <td mat-cell *matCellDef="let r">
            <span [class]="chipClass(r.status)">{{ r.status }}</span>
          </td>
        </ng-container>

        <ng-container matColumnDef="durationMs">
          <th mat-header-cell *matHeaderCellDef>Duration</th>
          <td mat-cell *matCellDef="let r">
            {{ r.durationMs != null ? r.durationMs + ' ms' : '—' }}
          </td>
        </ng-container>

        <ng-container matColumnDef="executedById">
          <th mat-header-cell *matHeaderCellDef>Executed by</th>
          <td mat-cell *matCellDef="let r">{{ userName(r.executedById) }}</td>
        </ng-container>

        <ng-container matColumnDef="executedAt">
          <th mat-header-cell *matHeaderCellDef>Executed at</th>
          <td mat-cell *matCellDef="let r">
            {{ r.executedAt ? (r.executedAt | date: 'medium') : '—' }}
          </td>
        </ng-container>

        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef></th>
          <td mat-cell *matCellDef="let r">
            @if (r.status === 'FAILED' && canReportBug()) {
              <a
                mat-icon-button
                color="warn"
                title="Report bug"
                [routerLink]="['/projects', projectId(), 'bugs', 'new']"
                [queryParams]="{ testResultId: r.id }">
                <mat-icon>bug_report</mat-icon>
              </a>
            }
            @if (canEdit()) {
              <button mat-icon-button title="Edit" (click)="edit(r)">
                <mat-icon>edit</mat-icon>
              </button>
              <button mat-icon-button title="Delete" (click)="remove(r)">
                <mat-icon>delete</mat-icon>
              </button>
            } @else if (!canReportBug()) {
              <span class="muted">—</span>
            }
          </td>
        </ng-container>

        <tr mat-header-row *matHeaderRowDef="cols"></tr>
        <tr mat-row *matRowDef="let row; columns: cols"></tr>
      </table>

      @if (!(loading$ | async) && ((results$ | async)?.length ?? 0) === 0) {
        <app-empty-state
          icon="checklist"
          title="No results yet"
          hint="Click 'Add result' to record the first test outcome." />
      }

      <mat-paginator
        [length]="(total$ | async) ?? 0"
        [pageIndex]="pageIndex"
        [pageSize]="pageSize"
        [pageSizeOptions]="[10, 20, 50]"
        (page)="onPage($event)" />
    }
  `,
  styles: [
    `
      .run {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: -8px;
        margin-bottom: 8px;
      }

      .actions {
        display: flex;
        gap: 8px;
      }

      .notice {
        padding: 8px 12px;
        border-radius: 4px;
        background: rgba(255, 193, 7, 0.16);
      }

      .empty {
        margin: 16px 0;
      }

      table {
        width: 100%;
      }
    `,
  ],
})
export class TestResultListComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly testRunApi = inject(TestRunService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(ProjectContextStore);
  private readonly actions$ = inject(Actions);
  private readonly summaryApi = inject(RunSummaryService);
  private readonly confirmService = inject(ConfirmService);
  private readonly caseDirectory = inject(TestCaseDirectoryService);
  private readonly userDirectory = inject(UserDirectoryService);

  readonly results$ = this.store.select(selectAllTestResults);
  readonly loading$ = this.store.select(selectTestResultsLoading);
  readonly total$ = this.store.select(selectTestResultsTotal);
  readonly cols = ['testCaseId', 'status', 'durationMs', 'executedById', 'executedAt', 'actions'];
  /** Снимок загруженной страницы — для `existingTestCaseIds` в диалоге. */
  private readonly allResults = this.store.selectSignal(selectAllTestResults);

  /** Подтягивает названия кейсов и имена исполнителей для загруженной страницы. */
  private readonly resolveNames = effect(() => {
    const rows = this.allResults();
    this.caseDirectory.resolve(rows.map((r) => r.testCaseId));
    this.userDirectory.resolve(rows.map((r) => r.executedById));
  });

  readonly caseTitle = this.caseDirectory.title.bind(this.caseDirectory);
  readonly userName = this.userDirectory.displayName.bind(this.userDirectory);

  readonly projectId = this.context.projectId;
  readonly testRun = signal<TestRun | null>(null);
  readonly runId = signal<string | null>(null);
  readonly canWrite = this.context.canWrite;
  readonly chipClass = chipClass;
  readonly summary = signal<RunSummary>(EMPTY_RUN_SUMMARY);

  /**
   * Права (`canExecuteResults` + проект ACTIVE) и доменное состояние прогона
   * (`IN_PROGRESS`) — разные условия, комбинируются явно.
   */
  readonly canEdit = computed(
    () =>
      this.context.canExecuteResults() &&
      this.context.canWrite() &&
      this.testRun()?.status === 'IN_PROGRESS',
  );

  /**
   * Завести баг на FAILED-результате можно и после завершения прогона: это
   * право на баги (`canManageBugs` + ACTIVE проект), а не на правку результата.
   */
  readonly canReportBug = computed(
    () => this.context.canManageBugs() && this.context.canWrite(),
  );

  pageSize = 20;
  pageIndex = 0;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const runId = params.get('runId');
      this.runId.set(runId);
      this.testRun.set(null);
      this.pageIndex = 0;
      this.summary.set(EMPTY_RUN_SUMMARY);

      if (!runId) return;

      this.loadTestRun(runId);
      this.load(0, this.pageSize);
      this.refreshSummary(runId);
    });

    // Удаление результата меняет статистику — перечитываем.
    this.actions$
      .pipe(
        ofType(TestResultActions.deleteSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        const runId = this.runId();
        if (runId) this.refreshSummary(runId);
      });
  }

  onPage(e: PageEvent): void {
    this.pageSize = e.pageSize;
    this.load(e.pageIndex, this.pageSize);
  }

  addResult(): void {
    const testRunId = this.runId();
    const projectId = this.projectId();
    if (!testRunId || !projectId || !this.canEdit()) return;

    this.openDialog({
      testRunId,
      projectId,
      existingTestCaseIds: this.allResults().map(r => r.testCaseId),
    });
  }

  edit(result: TestResult): void {
    const testRunId = this.runId();
    const projectId = this.projectId();
    if (!testRunId || !projectId || !this.canEdit()) return;

    this.openDialog({
      testRunId,
      projectId,
      existingTestCaseIds: this.allResults().map(r => r.testCaseId),
      result,
    });
  }

  remove(result: TestResult): void {
    if (!this.canEdit()) return;
    this.confirmService
      .confirm({
        title: 'Delete result',
        message: 'Delete this test result?',
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(TestResultActions.delete({ id: result.id }));
        }
      });
  }

  private loadTestRun(id: string): void {
    this.testRunApi.getById(id).pipe(take(1)).subscribe({
      next: (run) => {
        if (this.runId() === id) this.testRun.set(run);
      },
      error: () => {
        if (this.runId() === id) this.testRun.set(null);
      },
    });
  }

  private load(page: number, size: number): void {
    const testRunId = this.runId();
    if (!testRunId) return;

    this.pageIndex = page;
    this.store.dispatch(
      TestResultActions.loadMany({
        testRunId,
        page,
        size,
        sort: 'createdAt,desc',
      }),
    );
  }

  private openDialog(data: TestResultDialogData): void {
    this.dialog
      .open<TestResultFormDialogComponent, TestResultDialogData, boolean>(
        TestResultFormDialogComponent,
        { width: '560px', maxWidth: '90vw', data },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed) => {
        if (changed) {
          this.load(this.pageIndex, this.pageSize);
          const runId = this.runId();
          if (runId) this.refreshSummary(runId);
        }
      });
  }

  private refreshSummary(testRunId: string): void {
    this.summaryApi.load(testRunId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (summary) => this.summary.set(summary),
      error: () => this.summary.set(EMPTY_RUN_SUMMARY),
    });
  }
}
