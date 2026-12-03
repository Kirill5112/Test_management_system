import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  TestResult,
  TestResultStatus,
  TEST_RESULT_STATUSES,
} from '../../../core/models/test-result.model';
import { TestCasePickerComponent } from '../../../shared/pickers/test-case-picker/test-case-picker.component';
import { TestResultActions } from '../store/test-result.actions';

export interface TestResultDialogData {
  testRunId: string;
  projectId: string;
  /** Кейсы, уже добавленные в прогон (текущая страница списка) — UX-подсказка. */
  existingTestCaseIds: string[];
  result?: TestResult;
}

@Component({
  selector: 'app-test-result-form-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSelectModule,
    TestCasePickerComponent,
  ],
  template: `
    <h2 mat-dialog-title>{{ isEdit ? 'Edit test result' : 'New test result' }}</h2>

    <mat-dialog-content>
      <form [formGroup]="form" class="form">
        <app-test-case-picker
          formControlName="testCaseId"
          [projectId]="data.projectId"
          [excludedTestCaseIds]="data.existingTestCaseIds" />

        <mat-form-field>
          <mat-label>Status</mat-label>
          <mat-select formControlName="status">
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Duration, ms</mat-label>
          <input matInput type="number" min="0" formControlName="durationMs" />
          @if (form.controls.durationMs.hasError('min')) {
            <mat-error>Не может быть отрицательным</mat-error>
          }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Comment</mat-label>
          <textarea matInput formControlName="comment" rows="2"></textarea>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Actual result</mat-label>
          <textarea matInput formControlName="actualResult" rows="2"></textarea>
        </mat-form-field>
      </form>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="cancel()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="form.invalid || submitting()"
        (click)="submit()">
        {{ isEdit ? 'Save' : 'Create' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .form {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 8px;
        min-width: 420px;
      }
    `,
  ],
})
export class TestResultFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly dialogRef = inject(MatDialogRef<TestResultFormDialogComponent, boolean>);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<TestResultDialogData>(MAT_DIALOG_DATA);

  readonly statuses = TEST_RESULT_STATUSES;
  readonly submitting = signal(false);

  readonly form = this.fb.group({
    testCaseId: this.fb.control<string | null>(null, Validators.required),
    status: this.fb.nonNullable.control<TestResultStatus>('PASSED', Validators.required),
    comment: this.fb.control<string | null>(null),
    actualResult: this.fb.control<string | null>(null),
    durationMs: this.fb.control<number | null>(null, Validators.min(0)),
  });

  get isEdit(): boolean {
    return !!this.data.result;
  }

  ngOnInit(): void {
    this.actions$
      .pipe(
        ofType(TestResultActions.createSuccess, TestResultActions.updateSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.dialogRef.close(true));

    this.actions$
      .pipe(
        ofType(TestResultActions.createFailure, TestResultActions.updateFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.submitting.set(false));

    const result = this.data.result;
    if (result) {
      this.form.patchValue({
        testCaseId: result.testCaseId,
        status: result.status,
        comment: result.comment,
        actualResult: result.actualResult,
        durationMs: result.durationMs,
      });
      // testRunId / testCaseId иммутабельны — в update не отправляем.
      this.form.controls.testCaseId.disable();
    }
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    const raw = this.form.getRawValue();
    const durationMs = raw.durationMs == null ? null : Number(raw.durationMs);

    this.submitting.set(true);

    if (this.data.result) {
      this.store.dispatch(
        TestResultActions.update({
          id: this.data.result.id,
          request: {
            status: raw.status,
            comment: raw.comment,
            actualResult: raw.actualResult,
            durationMs,
          },
        }),
      );
    } else {
      this.store.dispatch(
        TestResultActions.create({
          testRunId: this.data.testRunId,
          request: {
            testCaseId: raw.testCaseId ?? '',
            status: raw.status,
            comment: raw.comment,
            actualResult: raw.actualResult,
            durationMs,
          },
        }),
      );
    }
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
