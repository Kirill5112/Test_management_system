import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take, map, switchMap } from 'rxjs';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TestCaseService } from '../../../core/api/test-case.service';
import { TestResultService } from '../../../core/api/test-result.service';
import { BugReportService } from '../../../core/api/bug-report.service';
import {
  BUG_PRIORITIES, BUG_SEVERITIES, BUG_STATUSES, BugPriority, BugSeverity, BugStatus,
} from '../../../core/models/bug-report.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { ProjectMemberPickerComponent } from '../../../shared/pickers/project-member-picker/project-member-picker.component';
import { BugReportActions } from '../store/bug-report.actions';

/**
 * Форма бага: создание (`/bugs/new`) и правка (`/bugs/:bugId/edit`).
 *
 * `projectId` берётся из контекста, `testResultId` — из query-параметра,
 * автора (`reporterId`) ставит сервер из токена. `projectId`/`testResultId`
 * подставляет `BugReportService`: в форме этих полей нет
 * (типы `BugReportCreateInput`/`BugReportUpdateRequest`).
 */
@Component({
  selector: 'app-bug-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, ProjectMemberPickerComponent,
  ],
  template: `
    <div class="page-header">
      <h1 class="page-title">{{ isEdit ? 'Edit bug' : 'New bug' }}</h1>
    </div>

    @if (!canEdit()) {
      <p class="notice">
        You need project membership and an <strong>ACTIVE</strong> project to save bugs.
      </p>
    }

    @if (linkedRunId(); as runId) {
      <p class="notice linked">
        <mat-icon>link</mat-icon>
        Created from a failed test result
        @if (linkedCaseTitle(); as caseTitle) {
          «{{ caseTitle }}»
        }
        —
        <a [routerLink]="['/projects', projectId(), 'runs', runId, 'results']">test results</a>
      </p>
    }

    <form [formGroup]="form" class="form" (ngSubmit)="submit()">
      <mat-form-field>
        <mat-label>Title</mat-label>
        <input matInput formControlName="title" maxlength="255" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Description</mat-label>
        <textarea matInput formControlName="description" rows="6"></textarea>
      </mat-form-field>

      <div class="row">
        <mat-form-field>
          <mat-label>Severity</mat-label>
          <mat-select formControlName="severity">
            @for (s of severities; track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Priority</mat-label>
          <mat-select formControlName="priority">
            @for (p of priorities; track p) {
              <mat-option [value]="p">{{ p }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (isEdit) {
          <mat-form-field>
            <mat-label>Status</mat-label>
            <mat-select formControlName="status">
              @for (s of statuses; track s) {
                <mat-option [value]="s">{{ s }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
      </div>

      @if (projectId(); as projectId) {
        <app-project-member-picker label="Assignee" [projectId]="projectId" formControlName="assigneeId" />
      }

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid || submitting() || !canEdit()">
          {{ isEdit ? 'Save' : 'Create' }}
        </button>
      </div>
    </form>
  `,
  styles: [`
    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }

    .linked {
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(63, 81, 181, 0.12);
    }

    .form {
      display: flex;
      flex-direction: column;
      max-width: 720px;
      gap: 12px;
    }

    .row {
      display: flex;
      gap: 12px;
    }

    .row mat-form-field {
      flex: 1 1 0;
    }

    .actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
  `],
})
export class BugFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly resultApi = inject(TestResultService);
  private readonly caseApi = inject(TestCaseService);
  private readonly bugApi = inject(BugReportService);
  private readonly context = inject(ProjectContextStore);

  readonly severities = BUG_SEVERITIES;
  readonly priorities = BUG_PRIORITIES;
  readonly statuses = BUG_STATUSES;
  readonly projectId = this.context.projectId;
  readonly canEdit = computed(
    () => this.context.canManageBugs() && this.context.canWrite(),
  );

  readonly submitting = signal(false);
  /** Прогон результата, из которого пришли в форму (`?testResultId=`). */
  readonly linkedRunId = signal<string | null>(null);
  /** Название кейса результата — чтобы плашка не показывала UUID. */
  readonly linkedCaseTitle = signal<string | null>(null);

  readonly form = this.fb.group({
    title: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(255)]),
    description: this.fb.control<string | null>(null),
    severity: this.fb.nonNullable.control<BugSeverity>('MAJOR', Validators.required),
    priority: this.fb.nonNullable.control<BugPriority>('MEDIUM', Validators.required),
    status: this.fb.nonNullable.control<BugStatus>('OPEN', Validators.required),
    assigneeId: this.fb.control<string | null>(null),
  });

  get isEdit(): boolean {
    return this.route.snapshot.paramMap.has('bugId');
  }

  ngOnInit(): void {
    const bugId = this.route.snapshot.paramMap.get('bugId');
    if (bugId) {
      this.loadBug(bugId);
    } else {
      const testResultId = this.route.snapshot.queryParamMap.get('testResultId');
      if (testResultId) this.prefillFromResult(testResultId);
    }

    this.actions$
      .pipe(
        ofType(BugReportActions.createFailure, BugReportActions.updateFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.submitting.set(false));
  }

  submit(): void {
    const projectId = this.projectId();
    if (!projectId || this.form.invalid || this.submitting() || !this.canEdit()) return;

    const raw = this.form.getRawValue();
    const base = {
      title: raw.title.trim(),
      description: raw.description?.trim() || null,
      severity: raw.severity,
      priority: raw.priority,
      assigneeId: raw.assigneeId,
    };

    this.submitting.set(true);

    const bugId = this.route.snapshot.paramMap.get('bugId');
    if (bugId) {
      this.actions$
        .pipe(ofType(BugReportActions.updateSuccess), take(1), takeUntilDestroyed(this.destroyRef))
        .subscribe(({ bugReport }) => {
          void this.router.navigate(['/projects', projectId, 'bugs', bugReport.id]);
        });

      this.store.dispatch(BugReportActions.update({
        id: bugId,
        request: { ...base, status: raw.status },
      }));
      return;
    }

    this.actions$
      .pipe(ofType(BugReportActions.createSuccess), take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ bugReport }) => {
        void this.router.navigate(['/projects', projectId, 'bugs', bugReport.id]);
      });

    // `testResultId` — из URL: сервер проверяет его существование и больше не меняет.
    const testResultId = this.route.snapshot.queryParamMap.get('testResultId');
    this.store.dispatch(BugReportActions.create({
      projectId,
      request: { ...base, testResultId },
    }));
  }

  cancel(): void {
    const projectId = this.projectId();
    if (!projectId) return;

    const bugId = this.route.snapshot.paramMap.get('bugId');
    void this.router.navigate(
      bugId
        ? ['/projects', projectId, 'bugs', bugId]
        : ['/projects', projectId, 'bugs'],
    );
  }

  private loadBug(bugId: string): void {
    this.bugApi.getById(bugId).pipe(take(1)).subscribe((bugReport) => {
      this.form.patchValue({
        title: bugReport.title,
        description: bugReport.description,
        severity: bugReport.severity,
        priority: bugReport.priority,
        status: bugReport.status,
        assigneeId: bugReport.assigneeId,
      });
      if (bugReport.testResultId) this.linkedFromResult(bugReport.testResultId);
    });
  }

  /**
   * Создание из FAILED результата: заголовок начинается с названия кейса,
   * в описание переносятся фактический результат и комментарий.
   */
  private prefillFromResult(testResultId: string): void {
    this.resultApi.getById(testResultId).pipe(
      take(1),
      switchMap((result) =>
        this.caseApi.getById(result.testCaseId).pipe(map((testCase) => ({ result, testCase }))),
      ),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ result, testCase }) => {
        this.linkedRunId.set(result.testRunId);
        this.linkedCaseTitle.set(testCase.title);
        this.form.patchValue({
          title: `[${testCase.title}] `.slice(0, 255),
          description: this.descriptionFromResult(result.actualResult, result.comment),
        });
      },
      // Результат мог быть удалён — заполняем форму вручную, ссылку не показываем.
      error: () => {
        this.linkedRunId.set(null);
        this.linkedCaseTitle.set(null);
      },
    });
  }

  private linkedFromResult(testResultId: string): void {
    this.resultApi.getById(testResultId).pipe(take(1)).subscribe({
      next: (result) => {
        this.linkedRunId.set(result.testRunId);
        this.caseApi.getById(result.testCaseId).pipe(take(1)).subscribe({
          next: (testCase) => this.linkedCaseTitle.set(testCase.title),
          error: () => this.linkedCaseTitle.set(null),
        });
      },
      error: () => {
        this.linkedRunId.set(null);
        this.linkedCaseTitle.set(null);
      },
    });
  }

  private descriptionFromResult(actualResult: string | null, comment: string | null): string {
    const lines: string[] = [];
    if (actualResult?.trim()) lines.push(`Actual result: ${actualResult.trim()}`);
    if (comment?.trim()) lines.push(`Comment: ${comment.trim()}`);
    return lines.join('\n');
  }
}
