import { Component, DestroyRef, OnInit, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { TestSuite } from '../../../core/models/test-suite.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestSuiteActions } from '../../test-suites/store/test-suite.actions';
import { selectAllTestSuites } from '../../test-suites/store/test-suite.selectors';
import { TestCaseActions } from '../store/test-case.actions';
import {
  selectSelectedTestCase,
  selectTestCasesLoading,
} from '../store/test-case.selectors';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';

/** Просмотр кейса: свойства + шаги таблицей. */
@Component({
  selector: 'app-case-detail',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatTableModule,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    @if (loading()) {
      <app-list-skeleton [block]="true" />
    }

    @if (testCase(); as c) {
      <div class="page-header">
        <div class="title-row">
          <h1 class="page-title">{{ c.title }}</h1>
          <mat-chip [highlighted]="c.status === 'ACTIVE'">{{ c.status }}</mat-chip>
        </div>

        <div class="actions">
          @if (canEdit()) {
            <a mat-stroked-button [routerLink]="['/projects', projectId(), 'cases', c.id, 'edit']">
              <mat-icon>edit</mat-icon>
              Edit
            </a>
            <button mat-stroked-button color="warn" (click)="remove(c)">
              <mat-icon>delete</mat-icon>
              Delete
            </button>
          }
          <a mat-button [routerLink]="['/projects', projectId(), 'suites', c.suiteId]">
            <mat-icon>arrow_back</mat-icon>
            To suite
          </a>
        </div>
      </div>

      <mat-card>
        <mat-card-content>
          <dl class="props">
            <dt>Suite</dt>
            <dd>
              <a [routerLink]="['/projects', projectId(), 'suites', c.suiteId]">{{ suiteName(c.suiteId) }}</a>
            </dd>
            <dt>Priority</dt><dd>{{ c.priority }}</dd>
            <dt>Type</dt><dd>{{ c.type }}</dd>
            <dt>Description</dt><dd>{{ c.description ?? '—' }}</dd>
            <dt>Preconditions</dt><dd>{{ c.preconditions ?? '—' }}</dd>
            <dt>Expected result</dt><dd>{{ c.expectedResult ?? '—' }}</dd>
            <dt>Created by</dt><dd>{{ createdBy() }}</dd>
            <dt>Created at</dt><dd>{{ c.createdAt | date: 'medium' }}</dd>
            <dt>Updated at</dt><dd>{{ c.updatedAt | date: 'medium' }}</dd>
          </dl>
        </mat-card-content>
      </mat-card>

      <h2 class="steps-title">Steps</h2>

      @if ((c.steps?.length ?? 0) === 0) {
        <app-empty-state
          icon="format_list_numbered"
          title="No steps"
          hint="This case has no reproduction steps yet." />
      } @else {
        <table mat-table [dataSource]="c.steps ?? []" class="mat-elevation-z2">
          <ng-container matColumnDef="order">
            <th mat-header-cell *matHeaderCellDef>#</th>
            <td mat-cell *matCellDef="let step; let i = index">{{ step.order ?? i + 1 }}</td>
          </ng-container>
          <ng-container matColumnDef="action">
            <th mat-header-cell *matHeaderCellDef>Action</th>
            <td mat-cell *matCellDef="let step">{{ step.action }}</td>
          </ng-container>
          <ng-container matColumnDef="expected">
            <th mat-header-cell *matHeaderCellDef>Expected</th>
            <td mat-cell *matCellDef="let step">{{ step.expected }}</td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="stepCols"></tr>
          <tr mat-row *matRowDef="let row; columns: stepCols"></tr>
        </table>
      }
    }
  `,
  styles: [`
    .title-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .title-row .page-title {
      margin: 0;
    }

    .actions {
      display: flex;
      gap: 8px;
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

    .steps-title {
      margin: 24px 0 8px;
      font-size: 18px;
      font-weight: 500;
    }

    table {
      width: 100%;
    }
  `],
})
export class CaseDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(ProjectContextStore);
  private readonly confirmService = inject(ConfirmService);
  private readonly userDirectory = inject(UserDirectoryService);

  readonly projectId = this.context.projectId;
  readonly canWrite = this.context.canWrite;
  readonly canEdit = computed(
    () => this.context.canManageRepository() && this.context.canWrite(),
  );

  readonly testCase = toSignal(this.store.select(selectSelectedTestCase), {
    initialValue: null,
  });
  readonly loading = toSignal(this.store.select(selectTestCasesLoading), {
    initialValue: false,
  });
  readonly suites = toSignal(this.store.select(selectAllTestSuites), {
    initialValue: [] as TestSuite[],
  });

  /** Подтягивает профиль автора кейса, чтобы не показывать UUID. */
  private readonly resolveAuthor = effect(() => {
    const testCase = this.testCase();
    if (testCase) this.userDirectory.resolve([testCase.createdById]);
  });

  readonly createdBy = computed(() => {
    const testCase = this.testCase();
    return testCase ? this.userDirectory.displayName(testCase.createdById) : '—';
  });

  readonly stepCols = ['order', 'action', 'expected'];

  ngOnInit(): void {
    const projectId = this.context.projectId();
    if (projectId && this.suites().length === 0) {
      this.store.dispatch(TestSuiteActions.loadMany({ projectId, size: 200 }));
    }

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const caseId = params.get('caseId');
        if (caseId) {
          this.store.dispatch(TestCaseActions.loadOne({ id: caseId }));
        }
      });
  }

  suiteName(suiteId: string): string {
    return this.suites().find(s => s.id === suiteId)?.name ?? suiteId;
  }

  remove(testCase: { id: string; title: string; suiteId: string }): void {
    const projectId = this.context.projectId();
    if (!this.canEdit() || !projectId) return;

    this.confirmService
      .confirm({
        title: 'Delete test case',
        message: `Delete test case "${testCase.title}"?`,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (!accepted) return;

        this.actions$
          .pipe(
            ofType(TestCaseActions.removeSuccess, TestCaseActions.removeFailure),
            take(1),
            takeUntilDestroyed(this.destroyRef),
          )
          .subscribe(action => {
            if (action.type !== TestCaseActions.removeSuccess.type) return;
            void this.router.navigate(['/projects', projectId, 'suites', testCase.suiteId]);
          });

        this.store.dispatch(TestCaseActions.remove({ id: testCase.id }));
      });
  }
}
