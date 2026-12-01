import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { UserService } from '../../../core/api/user.service';
import { USER_ROLES, USERNAME_PATTERN, User, UserRole } from '../../../core/models/user.model';
import { UsersActions } from '../store/users.actions';
import { ChangePasswordDialogComponent } from './change-password-dialog.component';

@Component({
  selector: 'app-users-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule,
    MatSelectModule, MatCheckboxModule, MatProgressSpinnerModule,
  ],
  template: `
    <h1>{{ isEdit ? 'Edit user' : 'New user' }}</h1>

    @if (loading()) {
      <mat-progress-spinner mode="indeterminate" diameter="40" />
    }

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Username</mat-label>
        <input matInput formControlName="username" maxlength="50" autocomplete="off" />
        @if (form.controls.username.hasError('pattern')) {
          <mat-error>Допустимы латиница, цифры, «_», «.», «-»</mat-error>
        }
        @if (form.controls.username.hasError('minlength') || form.controls.username.hasError('maxlength')) {
          <mat-error>3–50 символов</mat-error>
        }
      </mat-form-field>

      <mat-form-field>
        <mat-label>Email</mat-label>
        <input matInput type="email" formControlName="email" maxlength="255" autocomplete="off" />
        @if (form.controls.email.hasError('email')) {
          <mat-error>Некорректный email</mat-error>
        }
      </mat-form-field>

      @if (!isEdit) {
        <mat-form-field>
          <mat-label>Password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>8–100 characters</mat-hint>
          @if (form.controls.password.invalid && form.controls.password.touched) {
            <mat-error>Минимум 8 символов</mat-error>
          }
        </mat-form-field>
      }

      <mat-form-field>
        <mat-label>First name</mat-label>
        <input matInput formControlName="firstName" maxlength="100" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Last name</mat-label>
        <input matInput formControlName="lastName" maxlength="100" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Role</mat-label>
        <mat-select formControlName="role">
          @for (r of roles; track r) {
            <mat-option [value]="r">{{ r }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-checkbox formControlName="active">Active</mat-checkbox>

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        @if (isEdit) {
          <button mat-stroked-button type="button" (click)="changePassword()">
            Change password
          </button>
        }
        <button mat-flat-button color="primary" [disabled]="form.invalid">
          {{ isEdit ? 'Save' : 'Create' }}
        </button>
      </div>
    </form>
  `,
  styles: [`
    .form {
      display: flex;
      flex-direction: column;
      max-width: 560px;
      gap: 12px;
    }

    .actions {
      display: flex;
      gap: 8px;
    }
  `],
})
export class UsersFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly userApi = inject(UserService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly userId = this.route.snapshot.paramMap.get('userId');
  readonly isEdit = !!this.userId;
  readonly roles = USER_ROLES;

  readonly loading = signal(false);
  readonly user = signal<User | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [
      Validators.required,
      Validators.minLength(3),
      Validators.maxLength(50),
      Validators.pattern(USERNAME_PATTERN),
    ]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: [''],
    firstName: ['', [Validators.maxLength(100)]],
    lastName: ['', [Validators.maxLength(100)]],
    role: ['TESTER' as UserRole, [Validators.required]],
    active: [true],
  });

  ngOnInit(): void {
    if (!this.isEdit) {
      // Пароль обязателен только при создании.
      this.form.controls.password.setValidators([
        Validators.required, Validators.minLength(8), Validators.maxLength(100),
      ]);
      this.form.controls.password.updateValueAndValidity({ emitEvent: false });
      this.subscribeToResult();
      return;
    }

    // Правка: пароля в форме нет — он меняется отдельным диалогом.
    this.form.controls.password.disable({ emitEvent: false });
    this.subscribeToResult();

    this.loading.set(true);
    this.userApi.getById(this.userId!).pipe(take(1)).subscribe({
      next: (user) => {
        this.user.set(user);
        this.form.patchValue({
          username: user.username,
          email: user.email,
          firstName: user.firstName ?? '',
          lastName: user.lastName ?? '',
          role: user.role,
          active: user.active,
        });
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        void this.router.navigate(['/administration/users']);
      },
    });
  }

  submit(): void {
    if (this.form.invalid) return;

    const raw = this.form.getRawValue();
    const firstName = raw.firstName.trim() || null;
    const lastName = raw.lastName.trim() || null;

    if (this.isEdit) {
      this.store.dispatch(UsersActions.update({
        id: this.userId!,
        body: {
          username: raw.username.trim(),
          email: raw.email.trim(),
          firstName,
          lastName,
          role: raw.role,
          active: raw.active,
        },
      }));
    } else {
      this.store.dispatch(UsersActions.create({
        body: {
          username: raw.username.trim(),
          email: raw.email.trim(),
          password: raw.password,
          firstName,
          lastName,
          role: raw.role,
          active: raw.active,
        },
      }));
    }
  }

  changePassword(): void {
    const user = this.user();
    if (!user) return;

    this.dialog.open<ChangePasswordDialogComponent, { user: User }, boolean>(
      ChangePasswordDialogComponent,
      { width: '420px', maxWidth: '90vw', data: { user } },
    );
  }

  cancel(): void {
    void this.router.navigate(['/administration/users']);
  }

  private subscribeToResult(): void {
    this.actions$
      .pipe(
        ofType(UsersActions.createSuccess, UsersActions.updateSuccess),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => void this.router.navigate(['/administration/users']));
  }
}
