import { Component, DestroyRef, OnInit, computed, effect, inject, input } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take } from 'rxjs';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { TestCase } from '../../../core/models/test-case.model';
import { TestSuite } from '../../../core/models/test-suite.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestSuiteActions } from '../../test-suites/store/test-suite.actions';
import { selectAllTestSuites } from '../../test-suites/store/test-suite.selectors';
import { TestCaseActions } from '../store/test-case.actions';
import {
  selectAllTestCases,
  selectTestCasesLoading,
  selectTestCasesTotal,
} from '../store/test-case.selectors';
import {
  CaseMoveDialogComponent,
  CaseMoveDialogData,
} from './case-move-dialog.component';
import { ConfirmService } from '../../../shared/confirm/confirm.service';
import { EmptyStateComponent } from '../../../shared/empty-state/empty-state.component';
import { ListSkeletonComponent } from '../../../shared/skeleton/list-skeleton.component';
import { chipClass } from '../../../shared/status-chip/chip.util';

/**
 * Список кейсов: используется и в панели выбранного набора (`suiteId` задан),
 * и на плоском экране `/cases` (`suiteId` = null — все кейсы проекта, Б-4).
 */
@Component({
  selector: 'app-case-list',
  standalone: true,
  imports: [
    AsyncPipe,
    RouterLink,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatChipsModule,
    EmptyStateComponent,
    ListSkeletonComponent,
  ],
  template: `
    <div class="page-header">
      <h2 class="list-title">
        {{ suiteId() ? 'Test cases' : 'All test cases' }}
      </h2>
      @if (canEdit()) {
        <a
          mat-flat-button
          color="primary"
          [routerLink]="['/projects', projectId(), 'cases', 'new']"
          [queryParams]="{ suiteId: suiteId() }">
          <mat-icon>add</mat-icon>
          New case
        </a>
      }
    </div>

    @if (!canWrite()) {
      <p class="notice">
        Project is <strong>ARCHIVED</strong> — test cases are read-only.
      </p>
    }

    @if (loading$ | async) {
      <app-list-skeleton [rows]="12" />
    }

    <table mat-table [dataSource]="(cases$ | async) ?? []" class="mat-elevation-z2">
      <ng-container matColumnDef="title">
        <th mat-header-cell *matHeaderCellDef>Title</th>
        <td mat-cell *matCellDef="let c">
          <a [routerLink]="['/projects', projectId(), 'cases', c.id]">{{ c.title }}</a>
        </td>
      </ng-container>

      <ng-container matColumnDef="suite">
        <th mat-header-cell *matHeaderCellDef>Suite</th>
        <td mat-cell *matCellDef="let c">{{ suiteName(c.suiteId) }}</td>
      </ng-container>

      <ng-container matColumnDef="priority">
        <th mat-header-cell *matHeaderCellDef>Priority</th>
        <td mat-cell *matCellDef="let c">
          <span [class]="chipClass(c.priority)">{{ c.priority }}</span>
        </td>
      </ng-container>

      <ng-container matColumnDef="type">
        <th mat-header-cell *matHeaderCellDef>Type</th>
        <td mat-cell *matCellDef="let c">{{ c.type }}</td>
      </ng-container>

      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let c">
          <span [class]="chipClass(c.status)">{{ c.status }}</span>
        </td>
      </ng-container>

      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let c">
          @if (canEdit()) {
            <a mat-icon-button title="Edit" [routerLink]="['/projects', projectId(), 'cases', c.id, 'edit']">
              <mat-icon>edit</mat-icon>
            </a>
            <button mat-icon-button title="Move to another suite" (click)="move(c)">
              <mat-icon>drive_file_move</mat-icon>
            </button>
            <button mat-icon-button title="Delete" (click)="remove(c)">
              <mat-icon>delete</mat-icon>
            </button>
          } @else {
            <span class="muted">—</span>
          }
        </td>
      </ng-container>

      <tr mat-header-row *matHeaderRowDef="cols"></tr>
      <tr mat-row *matRowDef="let row; columns: cols"></tr>
    </table>

      @if (!(loading$ | async) && ((cases$ | async)?.length ?? 0) === 0) {
        <app-empty-state
          icon="assignment"
          title="No test cases yet"
          hint="Add your first test case to start building test suites.">
          @if (canEdit()) {
            <button mat-stroked-button color="primary" [routerLink]="['/projects', projectId(), 'cases', 'new']">
              <mat-icon>add</mat-icon> Add case
            </button>
          }
        </app-empty-state>
      }

    <mat-paginator
      [length]="(total$ | async) ?? 0"
      [pageIndex]="pageIndex"
      [pageSize]="pageSize"
      [pageSizeOptions]="[10, 20, 50]"
      (page)="onPage($event)" />
  `,
  styles: [`
    .list-title {
      margin: 0;
      font-size: 20px;
      font-weight: 500;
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
  `],
})
export class CaseListComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly context = inject(ProjectContextStore);
  private readonly confirmService = inject(ConfirmService);

  readonly suiteId = input<string | null>(null);

  readonly projectId = this.context.projectId;
  readonly canWrite = this.context.canWrite;
  readonly chipClass = chipClass;
  readonly canEdit = computed(
    () => this.context.canManageRepository() && this.context.canWrite(),
  );

  readonly cases$ = this.store.select(selectAllTestCases);
  readonly loading$ = this.store.select(selectTestCasesLoading);
  readonly total$ = this.store.select(selectTestCasesTotal);
  readonly cols = ['title', 'suite', 'priority', 'type', 'status', 'actions'];

  private suites: TestSuite[] = [];
  pageSize = 20;
  pageIndex = 0;

  constructor() {
    // Перезагрузка при смене контекста (набор ↔ проект) — в т.ч. при навигации по дереву.
    effect(() => {
      const projectId = this.context.projectId();
      const suiteId = this.suiteId();
      if (!projectId) return;
      this.pageIndex = 0;
      this.load(projectId, suiteId, 0, this.pageSize);
    });
  }

  ngOnInit(): void {
    // Имена наборов нужны колонке Suite; дерево могло их ещё не загрузить.
    this.store.select(selectAllTestSuites).pipe(take(1)).subscribe(suites => {
      this.suites = suites;
      const projectId = this.context.projectId();
      if (projectId && suites.length === 0) {
        this.store.dispatch(TestSuiteActions.loadMany({ projectId, size: 200 }));
      }
    });

    this.store.select(selectAllTestSuites)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(suites => { this.suites = suites; });
  }

  suiteName(suiteId: string): string {
    return this.suites.find(s => s.id === suiteId)?.name ?? suiteId;
  }

  onPage(e: PageEvent): void {
    const projectId = this.context.projectId();
    if (!projectId) return;
    this.pageSize = e.pageSize;
    this.pageIndex = e.pageIndex;
    this.load(projectId, this.suiteId(), e.pageIndex, e.pageSize);
  }

  remove(testCase: TestCase): void {
    if (!this.canEdit()) return;
    this.confirmService
      .confirm({
        title: 'Delete test case',
        message: `Delete test case "${testCase.title}"?`,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(TestCaseActions.remove({ id: testCase.id }));
        }
      });
  }

  move(testCase: TestCase): void {
    if (!this.canEdit()) return;

    const data: CaseMoveDialogData = {
      caseId: testCase.id,
      caseTitle: testCase.title,
      currentSuiteId: testCase.suiteId,
      suites: this.suites,
    };

    this.dialog
      .open<CaseMoveDialogComponent, CaseMoveDialogData, boolean>(
        CaseMoveDialogComponent,
        { width: '520px', maxWidth: '90vw', data },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(changed => {
        if (changed) {
          const projectId = this.context.projectId();
          if (projectId) this.load(projectId, this.suiteId(), this.pageIndex, this.pageSize);
        }
      });
  }

  private load(
    projectId: string,
    suiteId: string | null,
    page: number,
    size: number,
  ): void {
    // Бэкенд отдаёт приоритет `projectId` (ветвление projectId → suiteId → findAll),
    // поэтому оба фильтра одновременно не отправляем: для набора — только `suiteId`.
    this.store.dispatch(TestCaseActions.loadMany({
      ...(suiteId ? { suiteId } : { projectId }),
      page,
      size,
      sort: 'createdAt,desc',
    }));
  }
}
