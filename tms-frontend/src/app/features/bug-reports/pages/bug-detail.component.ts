import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take } from 'rxjs';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TestResultService } from '../../../core/api/test-result.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { BUG_RESOLVED_STATUSES, BugReport } from '../../../core/models/bug-report.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { BugReportActions } from '../store/bug-report.actions';
import {
  selectBugReportsLoading, selectSelectedBugReport,
} from '../store/bug-report.selectors';
import { ConfirmService } from '../../../shared/confirm/confirm.service';

/**
 * Детали бага. Связь с прогоном — через результат: `testResultId` →
 * `GET /test-results/{id}` → `testRunId` → экран результатов внутри прогона.
 */
@Component({
  selector: 'app-bug-detail',
  standalone: true,
  imports: [
    AsyncPipe, DatePipe, RouterLink, MatButtonModule, MatDialogModule, MatCardModule, MatChipsModule,
    MatIconModule, MatProgressSpinnerModule,
    ListSkeletonComponent,
  ],
  template: `
    @if (loading$ | async) {
      <app-list-skeleton [block]="true" />
    }

    @if (bug(); as b) {
      <div class="page-header">
        <div>
          <h1 class="page-title">{{ b.title }}</h1>
          <div class="chips">
            <span [class]="chipClass(b.status)">{{ b.status }}</span>
            <span [class]="chipClass(b.severity)">{{ b.severity }}</span>
            <span [class]="chipClass(b.priority)">Priority: {{ b.priority }}</span>
          </div>
        </div>

        <div class="actions">
          @if (canEdit()) {
            <a mat-flat-button color="primary" [routerLink]="['./edit']">
              <mat-icon>edit</mat-icon>
              Edit
            </a>
            <button mat-stroked-button color="warn" (click)="remove(b)">
              <mat-icon>delete</mat-icon>
              Delete
            </button>
          }
          <a mat-stroked-button [routerLink]="['/projects', projectId(), 'bugs']">
            <mat-icon>arrow_back</mat-icon>
            To bugs
          </a>
        </div>
      </div>

      <mat-card>
        <mat-card-content>
          <dl class="fields">
            <dt>Assignee</dt>
            <dd>{{ directory.displayName(b.assigneeId) }}</dd>

            <dt>Reporter</dt>
            <dd>{{ directory.displayName(b.reporterId) }}</dd>

            <dt>Created</dt>
            <dd>{{ b.createdAt | date: 'medium' }}</dd>

            <dt>Updated</dt>
            <dd>{{ b.updatedAt | date: 'medium' }}</dd>

            @if (isResolved(b)) {
              <dt>Resolved</dt>
              <dd>{{ b.resolvedAt ? (b.resolvedAt | date: 'medium') : '—' }}</dd>
            }

            @if (runId(); as runId) {
              <dt>Test run</dt>
              <dd>
                <a [routerLink]="['/projects', projectId(), 'runs', runId, 'results']">
                  Test results of the run
                </a>
              </dd>
            }
          </dl>

          <h2 class="section-title">Description</h2>
          <p class="description">{{ b.description || '—' }}</p>
        </mat-card-content>
      </mat-card>
    } @else if (!(loading$ | async)) {
      <p class="muted">Bug not found.</p>
    }
  `,
  styles: [`
    .chips,
    .actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .actions { justify-content: flex-end; }

    .fields {
      display: grid;
      grid-template-columns: 140px 1fr;
      gap: 6px 16px;
      margin: 0 0 24px;
    }

    .fields dt {
      color: rgba(0, 0, 0, 0.6);
      font-size: 13px;
    }

    .fields dd { margin: 0; }

    .section-title {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: 500;
    }

    .description {
      margin: 0;
      white-space: pre-wrap;
    }
  `],
})
export class BugDetailComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly resultApi = inject(TestResultService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly confirmService = inject(ConfirmService);
  readonly directory = inject(UserDirectoryService);
  readonly chipClass = chipClass;

  private readonly context = inject(ProjectContextStore);

  readonly loading$ = this.store.select(selectBugReportsLoading);
  readonly bug = this.store.selectSignal(selectSelectedBugReport);
  readonly projectId = this.context.projectId;
  readonly canEdit = computed(
    () => this.context.canManageBugs() && this.context.canWrite(),
  );

  /** Прогон результата, к которому привязан баг (ссылка на экран результатов). */
  readonly runId = signal<string | null>(null);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const bugId = params.get('bugId');
        this.runId.set(null);
        if (bugId) this.store.dispatch(BugReportActions.loadOne({ id: bugId }));
      });

    this.store
      .select(selectSelectedBugReport)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((bug) => {
        if (!bug) return;
        this.directory.resolve([bug.assigneeId, bug.reporterId]);
        if (bug.testResultId) this.loadRunId(bug.testResultId);
      });

    this.actions$
      .pipe(ofType(BugReportActions.removeSuccess), take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.snackBar.open('Bug deleted', 'OK', { duration: 3000 });
        const projectId = this.projectId();
        // После удаления всегда возвращаемся к списку.
        if (projectId) {
          void this.router.navigate(['/projects', projectId, 'bugs']);
        }
      });
  }

  remove(bug: BugReport): void {
    if (!this.canEdit()) return;
    this.confirmService
      .confirm({
        title: 'Delete bug',
        message: `Delete bug "${bug.title}"?`,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(BugReportActions.remove({ id: bug.id }));
        }
      });
  }

  /** `resolvedAt` имеет смысл только у RESOLVED/CLOSED: в других статусах сервер его обнуляет. */
  isResolved(bug: BugReport): boolean {
    return BUG_RESOLVED_STATUSES.includes(bug.status);
  }

  private loadRunId(testResultId: string): void {
    this.resultApi.getById(testResultId).pipe(take(1)).subscribe({
      next: (result) => this.runId.set(result.testRunId),
      // Результат мог быть удалён — ссылку просто не показываем.
      error: () => this.runId.set(null),
    });
  }
}
