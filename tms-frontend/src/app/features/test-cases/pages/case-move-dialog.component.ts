import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TestSuite } from '../../../core/models/test-suite.model';
import { TestCaseActions } from '../store/test-case.actions';

export interface CaseMoveDialogData {
  caseId: string;
  caseTitle: string;
  currentSuiteId: string;
  suites: TestSuite[];
}

/** Перемещение кейса между наборами — отдельный PATCH, не полная форма (Б-14). */
@Component({
  selector: 'app-case-move-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Move test case</h2>

    <mat-dialog-content>
      <p class="muted">"{{ data.caseTitle }}"</p>
      <form [formGroup]="form" class="form">
        <mat-form-field>
          <mat-label>Target suite</mat-label>
          <mat-select formControlName="suiteId">
            @for (s of targetSuites; track s.id) {
              <mat-option [value]="s.id">{{ s.name }}</mat-option>
            }
          </mat-select>
          @if (form.controls.suiteId.hasError('required')) {
            <mat-error>Обязательное поле</mat-error>
          }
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
        Move
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
      min-width: 420px;
    }
  `],
})
export class CaseMoveDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly dialogRef = inject(MatDialogRef<CaseMoveDialogComponent, boolean>);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<CaseMoveDialogData>(MAT_DIALOG_DATA);

  readonly submitting = signal(false);
  readonly targetSuites: TestSuite[];

  readonly form = this.fb.group({
    suiteId: this.fb.control<string | null>(null, Validators.required),
  });

  constructor() {
    this.targetSuites = this.data.suites.filter(s => s.id !== this.data.currentSuiteId);
  }

  ngOnInit(): void {
    this.actions$
      .pipe(
        ofType(TestCaseActions.moveSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.dialogRef.close(true));

    this.actions$
      .pipe(
        ofType(TestCaseActions.moveFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.submitting.set(false));
  }

  submit(): void {
    const suiteId = this.form.getRawValue().suiteId;
    if (this.form.invalid || !suiteId || this.submitting()) return;

    this.submitting.set(true);
    this.store.dispatch(TestCaseActions.move({ id: this.data.caseId, suiteId }));
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
