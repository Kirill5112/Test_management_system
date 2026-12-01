import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { User } from '../../../core/models/user.model';
import { UsersActions } from '../store/users.actions';

export interface ChangePasswordDialogData {
  user: User;
}

@Component({
  selector: 'app-change-password-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Change password</h2>

    <mat-dialog-content>
      <p class="muted">User: <code>{{ data.user.username }}</code></p>
      <form [formGroup]="form" class="form">
        <mat-form-field>
          <mat-label>New password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>8–100 characters</mat-hint>
          @if (form.controls.password.hasError('minlength') || form.controls.password.hasError('required')) {
            <mat-error>Минимум 8 символов</mat-error>
          }
          @if (form.controls.password.hasError('maxlength')) {
            <mat-error>Максимум 100 символов</mat-error>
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
        Save
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 8px;
    }
  `],
})
export class ChangePasswordDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly dialogRef = inject(MatDialogRef<ChangePasswordDialogComponent, boolean>);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = inject<ChangePasswordDialogData>(MAT_DIALOG_DATA);
  readonly submitting = signal(false);

  readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
  });

  constructor() {
    this.actions$
      .pipe(
        ofType(UsersActions.changePasswordSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.dialogRef.close(true));

    this.actions$
      .pipe(
        ofType(UsersActions.changePasswordFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.submitting.set(false));
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    this.submitting.set(true);
    this.store.dispatch(UsersActions.changePassword({
      id: this.data.user.id,
      body: { password: this.form.getRawValue().password },
    }));
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
