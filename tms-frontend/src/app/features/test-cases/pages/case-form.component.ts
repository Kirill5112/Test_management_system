import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TestCaseService } from '../../../core/api/test-case.service';
import {
  TEST_CASE_PRIORITIES,
  TEST_CASE_STATUSES,
  TEST_CASE_TYPES,
  TestCasePriority,
  TestCaseStatus,
  TestCaseStep,
  TestCaseType,
} from '../../../core/models/test-case.model';
import { TestSuite } from '../../../core/models/test-suite.model';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestSuiteActions } from '../../test-suites/store/test-suite.actions';
import { selectAllTestSuites } from '../../test-suites/store/test-suite.selectors';
import { TestCaseActions } from '../store/test-case.actions';

type StepFormGroup = FormGroup<{
  action: FormControl<string>;
  expected: FormControl<string>;
}>;

/** Создание/правка кейса + редактор шагов (`steps[]` — JSONB). */
@Component({
  selector: 'app-case-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h1 class="page-title">{{ isEdit ? 'Edit test case' : 'New test case' }}</h1>

    @if (!canWrite()) {
      <p class="notice">
        Project is <strong>ARCHIVED</strong> — test cases are read-only.
      </p>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Suite</mat-label>
        <mat-select formControlName="suiteId">
          @for (s of suites(); track s.id) {
            <mat-option [value]="s.id">{{ s.name }}</mat-option>
          }
        </mat-select>
        @if (form.controls.suiteId.hasError('required')) {
          <mat-error>Обязательное поле</mat-error>
        }
      </mat-form-field>

      <mat-form-field>
        <mat-label>Title</mat-label>
        <input matInput formControlName="title" maxlength="255" />
        @if (form.controls.title.hasError('required')) {
          <mat-error>Обязательное поле</mat-error>
        }
      </mat-form-field>

      <div class="row">
        <mat-form-field>
          <mat-label>Priority</mat-label>
          <mat-select formControlName="priority">
            @for (p of priorities; track p) {
              <mat-option [value]="p">{{ p }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Type</mat-label>
          <mat-select formControlName="type">
            @for (t of types; track t) {
              <mat-option [value]="t">{{ t }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Status</mat-label>
          <mat-select formControlName="status">
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>

      <mat-form-field>
        <mat-label>Description</mat-label>
        <textarea matInput formControlName="description" rows="3"></textarea>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Preconditions</mat-label>
        <textarea matInput formControlName="preconditions" rows="3"></textarea>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Expected result</mat-label>
        <textarea matInput formControlName="expectedResult" rows="3"></textarea>
      </mat-form-field>

      <h2 class="steps-title">Steps</h2>

      <div formArrayName="steps" class="steps">
        @for (step of stepControls; track $index; let i = $index) {
          <div class="step-row" [formGroupName]="i">
            <span class="step-order">{{ i + 1 }}</span>

            <mat-form-field class="step-field">
              <mat-label>Action</mat-label>
              <input matInput formControlName="action" />
            </mat-form-field>

            <mat-form-field class="step-field">
              <mat-label>Expected</mat-label>
              <input matInput formControlName="expected" />
            </mat-form-field>

            <button mat-icon-button type="button" title="Move up" [disabled]="i === 0"
                    (click)="moveStep(i, -1)">
              <mat-icon>arrow_upward</mat-icon>
            </button>
            <button mat-icon-button type="button" title="Move down"
                    [disabled]="i === stepControls.length - 1" (click)="moveStep(i, 1)">
              <mat-icon>arrow_downward</mat-icon>
            </button>
            <button mat-icon-button type="button" title="Remove step" (click)="removeStep(i)">
              <mat-icon>delete</mat-icon>
            </button>
          </div>
        }
      </div>

      <div>
        <button mat-stroked-button type="button" (click)="addStep()">
          <mat-icon>add</mat-icon>
          Add step
        </button>
      </div>

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid || submitting() || !canWrite()">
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

    .form {
      display: flex;
      flex-direction: column;
      max-width: 760px;
      gap: 12px;
    }

    .row {
      display: flex;
      gap: 12px;
    }

    .row mat-form-field {
      flex: 1 1 0;
    }

    .steps-title {
      margin: 8px 0 0;
      font-size: 18px;
      font-weight: 500;
    }

    .steps {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .step-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .step-order {
      flex: 0 0 24px;
      text-align: right;
      color: rgba(0, 0, 0, 0.6);
    }

    .step-field {
      flex: 1 1 0;
      min-width: 0;
    }

    /* Кнопки не сжимаются: иначе иконки обрезаются до «ar»/«de». */
    .step-row button {
      flex: 0 0 auto;
    }

    .actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
  `],
})
export class CaseFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(TestCaseService);
  private readonly context = inject(ProjectContextStore);

  readonly priorities = TEST_CASE_PRIORITIES;
  readonly types = TEST_CASE_TYPES;
  readonly statuses = TEST_CASE_STATUSES;
  readonly canWrite = this.context.canWrite;
  readonly canEdit = computed(
    () => this.context.canManageRepository() && this.context.canWrite(),
  );

  readonly suites = toSignal(this.store.select(selectAllTestSuites), {
    initialValue: [] as TestSuite[],
  });

  readonly submitting = signal(false);

  readonly form = this.fb.group({
    suiteId: this.fb.control<string | null>(null, Validators.required),
    title: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(255)]),
    description: this.fb.control<string | null>(null),
    preconditions: this.fb.control<string | null>(null),
    expectedResult: this.fb.control<string | null>(null),
    priority: this.fb.nonNullable.control<TestCasePriority>('MEDIUM', Validators.required),
    type: this.fb.nonNullable.control<TestCaseType>('MANUAL', Validators.required),
    status: this.fb.nonNullable.control<TestCaseStatus>('DRAFT', Validators.required),
    steps: this.fb.array<StepFormGroup>([]),
  });

  get steps(): FormArray<StepFormGroup> {
    return this.form.controls.steps;
  }

  get isEdit(): boolean {
    return this.route.snapshot.paramMap.has('caseId');
  }

  get stepControls(): StepFormGroup[] {
    return this.steps.controls;
  }

  ngOnInit(): void {
    const projectId = this.context.projectId();
    if (!projectId) return;

    if (this.suites().length === 0) {
      this.store.dispatch(TestSuiteActions.loadMany({ projectId, size: 200 }));
    }

    const caseId = this.route.snapshot.paramMap.get('caseId');
    if (caseId) {
      this.loadCase(caseId);
    } else {
      const suiteId = this.route.snapshot.queryParamMap.get('suiteId');
      this.form.patchValue({ suiteId });
    }

    this.actions$
      .pipe(ofType(TestCaseActions.createFailure, TestCaseActions.updateFailure),
        takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.submitting.set(false));
  }

  addStep(): void {
    this.steps.push(this.createStep('', ''));
  }

  removeStep(index: number): void {
    this.steps.removeAt(index);
  }

  /**
   * Перестановка шагов выполняется **обменом значений**, а не перестановкой
   * control-инстансов в `FormArray`. `removeAt` + `insert` ломает привязку
   * `formGroupName="index"` (NG01055: `steps -> N -> expected`): пока массив
   * короче, чем views, `formControlName` отвязывается от контрола, и введённые
   * значения теряются при сохранении.
   */
  moveStep(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.steps.length) return;

    const current = this.steps.at(index);
    const other = this.steps.at(target);
    const currentValue = current.getRawValue();
    current.patchValue(other.getRawValue());
    other.patchValue(currentValue);
  }

  submit(): void {
    const projectId = this.context.projectId();
    if (!projectId || this.form.invalid || this.submitting() || !this.canEdit()) return;

    const raw = this.form.getRawValue();
    const steps: TestCaseStep[] = this.steps.getRawValue().map((step, index) => ({
      order: index + 1,
      action: step.action.trim(),
      expected: step.expected.trim(),
    }));

    const base = {
      title: raw.title.trim(),
      description: raw.description?.trim() || null,
      preconditions: raw.preconditions?.trim() || null,
      steps,
      expectedResult: raw.expectedResult?.trim() || null,
      priority: raw.priority,
      type: raw.type,
    };

    this.submitting.set(true);

    const caseId = this.route.snapshot.paramMap.get('caseId');
    if (caseId) {
      this.actions$
        .pipe(ofType(TestCaseActions.updateSuccess), take(1), takeUntilDestroyed(this.destroyRef))
        .subscribe(({ testCase }) => {
          void this.router.navigate(['/projects', projectId, 'cases', testCase.id]);
        });

      this.store.dispatch(TestCaseActions.update({
        id: caseId,
        request: { ...base, status: raw.status },
      }));
      return;
    }

    const suiteId = raw.suiteId;
    if (!suiteId) {
      this.submitting.set(false);
      return;
    }

    this.actions$
      .pipe(ofType(TestCaseActions.createSuccess), take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ testCase }) => {
        void this.router.navigate(['/projects', projectId, 'cases', testCase.id]);
      });

    this.store.dispatch(TestCaseActions.create({
      suiteId,
      request: { ...base, status: raw.status },
    }));
  }

  cancel(): void {
    const projectId = this.context.projectId();
    const suiteId = this.form.getRawValue().suiteId;
    if (!projectId) return;

    if (suiteId) {
      void this.router.navigate(['/projects', projectId, 'suites', suiteId]);
    } else {
      void this.router.navigate(['/projects', projectId, 'cases']);
    }
  }

  private loadCase(caseId: string): void {
    this.api.getById(caseId).pipe(take(1)).subscribe(testCase => {
      this.form.patchValue({
        suiteId: testCase.suiteId,
        title: testCase.title,
        description: testCase.description,
        preconditions: testCase.preconditions,
        expectedResult: testCase.expectedResult,
        priority: testCase.priority,
        type: testCase.type,
        status: testCase.status,
      });
      // Набор иммутабелен в PUT — перемещение только через PATCH /{id}/suite.
      this.form.controls.suiteId.disable();

      this.steps.clear();
      for (const step of testCase.steps ?? []) {
        this.steps.push(this.createStep(step.action, step.expected));
      }
    });
  }

  private createStep(action: string, expected: string): StepFormGroup {
    return this.fb.nonNullable.group({
      action: [action],
      expected: [expected],
    });
  }
}
