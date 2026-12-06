import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { RunSummaryService } from '../../../core/api/run-summary.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { EMPTY_RUN_SUMMARY, RunSummary } from '../../../core/models/run-summary.model';
import { RunSummaryComponent } from '../../../shared/run-summary/run-summary.component';
import { TestRunActions } from '../store/test-run.actions';
import {
  selectSelectedTestRun,
  selectTestRunLoading,
} from '../store/test-run.selectors';

@Component({
  selector: 'app-test-run-detail',
  standalone: true,
  imports: [
    AsyncPipe, DatePipe, RouterLink,
    MatButtonModule, MatIconModule, MatCardModule,
    MatChipsModule, MatProgressSpinnerModule,
    ListSkeletonComponent,
    RunSummaryComponent,
  ],
  template: `
    @if (loading$ | async) {
      <app-list-skeleton [block]="true" />
    }

    @if (run$ | async; as run) {
      <div class="header">
        <h1>{{ run.name }}</h1>
        <span [class]="chipClass(run.status)">{{ run.status }}</span>
      </div>

      <div class="actions">
        @if (canManage()) {
          @if (run.status === 'CREATED') {
            <button mat-flat-button color="primary" (click)="start(run.id)">
              <mat-icon>play_arrow</mat-icon> Start
            </button>
            <a mat-stroked-button [routerLink]="['edit']">
              <mat-icon>edit</mat-icon> Edit
            </a>
          }
          @if (run.status === 'IN_PROGRESS') {
            <button mat-flat-button color="primary" (click)="complete(run.id)">
              <mat-icon>check</mat-icon> Complete
            </button>
          }
          @if (run.status === 'CREATED' || run.status === 'IN_PROGRESS') {
            <button mat-stroked-button color="warn" (click)="abort(run.id)">
              <mat-icon>stop</mat-icon> Abort
            </button>
          }
        }
        <a mat-stroked-button [routerLink]="['results']">
          <mat-icon>check_circle</mat-icon> Results
        </a>
        <a mat-button routerLink="..">
          <mat-icon>arrow_back</mat-icon> Back
        </a>
      </div>

      @if (!canWrite()) {
        <p class="notice">
          Project is <strong>ARCHIVED</strong> — write operations are disabled.
        </p>
      }

      <app-run-summary [summary]="summary()" />

      <mat-card>
        <mat-card-content>
          <dl class="props">
            <dt>ID</dt><dd><code>{{ run.id }}</code></dd>
            <dt>Project</dt>
            <dd>
              @if (project(); as p) {
                <a [routerLink]="['/projects', p.id, 'overview']">{{ p.name }}</a>
              } @else {
                <code>{{ run.projectId }}</code>
              }
            </dd>
            <dt>Description</dt><dd>{{ run.description ?? '—' }}</dd>
            <dt>Environment</dt><dd>{{ run.environment ?? '—' }}</dd>
            <dt>Build version</dt><dd>{{ run.buildVersion ?? '—' }}</dd>
            <dt>Created by</dt><dd>{{ createdBy() }}</dd>
            <dt>Created at</dt><dd>{{ run.createdAt | date: 'medium' }}</dd>
            <dt>Started at</dt><dd>{{ run.startedAt ? (run.startedAt | date: 'medium') : '—' }}</dd>
            <dt>Finished at</dt><dd>{{ run.finishedAt ? (run.finishedAt | date: 'medium') : '—' }}</dd>
          </dl>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: [`
    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }

    .actions {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }

    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }

    .props {
      display: grid;
      grid-template-columns: 160px 1fr;
      row-gap: 8px;
      margin: 0;
    }

    .props dt {
      font-weight: 500;
      color: rgba(0, 0, 0, 0.6);
    }

    .props dd {
      margin: 0;
    }
  `],
})
export class TestRunDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(Store);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(ProjectContextStore);
  private readonly actions$ = inject(Actions);
  private readonly summaryApi = inject(RunSummaryService);
  private readonly userDirectory = inject(UserDirectoryService);

  readonly run$ = this.store.select(selectSelectedTestRun);
  readonly loading$ = this.store.select(selectTestRunLoading);
  readonly project = this.context.project;
  readonly canWrite = this.context.canWrite;
  readonly chipClass = chipClass;
  readonly summary = signal<RunSummary>(EMPTY_RUN_SUMMARY);

  /** Снимок прогона в signal-виде — нужен для `createdBy`. */
  private readonly selectedRun = this.store.selectSignal(selectSelectedTestRun);

  /** Подтягивает профиль автора прогона, чтобы не показывать UUID. */
  private readonly resolveAuthor = effect(() => {
    const run = this.selectedRun();
    if (run) this.userDirectory.resolve([run.createdById]);
  });

  readonly createdBy = computed(() => {
    const run = this.selectedRun();
    return run ? this.userDirectory.displayName(run.createdById) : '—';
  });

  /** Права на действия с прогоном: членство + проект ACTIVE. */
  readonly canManage = computed(
    () => this.context.canManageRuns() && this.context.canWrite(),
  );

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const runId = params.get('runId');
        this.summary.set(EMPTY_RUN_SUMMARY);
        if (runId) {
          this.store.dispatch(TestRunActions.loadOne({ id: runId }));
          this.loadSummary(runId);
        }
      });

    // start/complete/abort меняют статус прогона — статистику перечитываем,
    // чтобы карточка не осталась снимком «до» действия.
    this.actions$
      .pipe(
        ofType(
          TestRunActions.startSuccess,
          TestRunActions.completeSuccess,
          TestRunActions.abortSuccess,
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ run }) => this.loadSummary(run.id));
  }

  start(id: string): void {
    this.store.dispatch(TestRunActions.start({ id }));
  }

  complete(id: string): void {
    this.store.dispatch(TestRunActions.complete({ id }));
  }

  abort(id: string): void {
    this.store.dispatch(TestRunActions.abort({ id }));
  }

  private loadSummary(testRunId: string): void {
    this.summaryApi.load(testRunId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (summary) => this.summary.set(summary),
      // Ошибку показывает интерсептор; здесь лишь не оставляем устаревший снимок.
      error: () => this.summary.set(EMPTY_RUN_SUMMARY),
    });
  }
}
