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
import { TestResultActions } from '../store/test-result.actions';

export interface TestResultDialogData {
  testRunId: string;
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
  ],
  template: `
    <h2 mat-dialog-title>{{ isEdit ? 'Edit test result' : 'New test result' }}</h2>

    <mat-dialog-content>
      <form [formGroup]="form" class="form">
        <mat-form-field>
          <mat-label>Test case ID (UUID)</mat-label>
          <input matInput formControlName="testCaseId" />
          @if (form.controls.testCaseId.hasError('required')) {
            <mat-error>Обязательное поле</mat-error>
          }
        </mat-form-field>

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

        <mat-form-field>
          <mat-label>Executed by (user UUID, optional)</mat-label>
          <input matInput formControlName="executedById" />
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
    testCaseId: this.fb.nonNullable.control('', Validators.required),
    status: this.fb.nonNullable.control<TestResultStatus>('PASSED', Validators.required),
    comment: this.fb.control<string | null>(null),
    actualResult: this.fb.control<string | null>(null),
    durationMs: this.fb.control<number | null>(null, Validators.min(0)),
    executedById: this.fb.control<string | null>(null),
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
        executedById: result.executedById,
      });
      // testRunId / testCaseId иммутабельны — в update не отправляем.
      this.form.controls.testCaseId.disable();
    }
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    const raw = this.form.getRawValue();
    const durationMs = raw.durationMs == null ? null : Number(raw.durationMs);
    const executedById = raw.executedById?.trim() || null;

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
            executedById,
          },
        }),
      );
    } else {
      this.store.dispatch(
        TestResultActions.create({
          request: {
            testRunId: this.data.testRunId,
            testCaseId: raw.testCaseId.trim(),
            status: raw.status,
            comment: raw.comment,
            actualResult: raw.actualResult,
            durationMs,
            executedById,
          },
        }),
      );
    }
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
