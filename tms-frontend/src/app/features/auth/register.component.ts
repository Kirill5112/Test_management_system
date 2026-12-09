import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/auth/auth.service';
import { ErrorResponse } from '../../core/models/error-response.model';
import { USERNAME_PATTERN } from '../../core/models/user.model';

/**
 * Регистрация: сервер выдаёт роль `TESTER` и сразу возвращает токен
 * (авто-логин), поэтому после успеха уводим в приложение.
 */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    ReactiveFormsModule, RouterLink,
    MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="auth-page">
      <mat-card class="auth-card">
        <mat-card-header>
          <mat-card-title>Create a TMS account</mat-card-title>
        </mat-card-header>

        <mat-card-content>
          <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
            <mat-form-field>
              <mat-label>Username</mat-label>
              <input matInput formControlName="username" maxlength="50" autocomplete="username" />
              @if (form.controls.username.hasError('required')) {
                <mat-error>Username is required</mat-error>
              } @else if (form.controls.username.hasError('minlength') || form.controls.username.hasError('maxlength')) {
                <mat-error>3–50 characters</mat-error>
              } @else if (form.controls.username.hasError('pattern')) {
                <mat-error>Only letters, digits, "_", ".", "-"</mat-error>
              }
            </mat-form-field>

            <mat-form-field>
              <mat-label>Email</mat-label>
              <input matInput type="email" formControlName="email" maxlength="255" autocomplete="email" />
              @if (form.controls.email.hasError('required')) {
                <mat-error>Email is required</mat-error>
              } @else if (form.controls.email.hasError('email')) {
                <mat-error>Enter a valid email</mat-error>
              }
            </mat-form-field>

            <mat-form-field>
              <mat-label>Password</mat-label>
              <input matInput type="password" formControlName="password" autocomplete="new-password" />
              <mat-hint>6–100 characters</mat-hint>
              @if (form.controls.password.hasError('required')) {
                <mat-error>Password is required</mat-error>
              } @else if (form.controls.password.hasError('minlength') || form.controls.password.hasError('maxlength')) {
                <mat-error>6–100 characters</mat-error>
              }
            </mat-form-field>

            <mat-form-field>
              <mat-label>First name</mat-label>
              <input matInput formControlName="firstName" maxlength="100" autocomplete="given-name" />
            </mat-form-field>

            <mat-form-field>
              <mat-label>Last name</mat-label>
              <input matInput formControlName="lastName" maxlength="100" autocomplete="family-name" />
            </mat-form-field>

            @if (error(); as message) {
              <p class="auth-error" role="alert">{{ message }}</p>
            }

            <button mat-flat-button color="primary" [disabled]="form.invalid || submitting()">
              @if (submitting()) {
                <mat-progress-spinner mode="indeterminate" diameter="20" />
              } @else {
                Create account
              }
            </button>
          </form>
        </mat-card-content>

        <mat-card-actions>
          <span class="auth-hint">Already registered?</span>
          <a mat-button routerLink="/login">Sign in</a>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
  styles: [`
    .auth-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f5f5f5;
      padding: 24px;
    }

    .auth-card {
      width: 100%;
      max-width: 400px;
    }

    .auth-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-top: 16px;
    }

    .auth-error {
      margin: 0;
      color: #b3261e;
      font-size: 14px;
    }

    .auth-hint {
      font-size: 14px;
      color: rgba(0, 0, 0, 0.6);
    }
  `],
})
export class RegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [
      Validators.required,
      Validators.minLength(3),
      Validators.maxLength(50),
      Validators.pattern(USERNAME_PATTERN),
    ]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(100)]],
    firstName: ['', [Validators.maxLength(100)]],
    lastName: ['', [Validators.maxLength(100)]],
  });

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl(this.targetUrl());
    }
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    this.submitting.set(true);
    this.error.set(null);

    const raw = this.form.getRawValue();
    this.auth.register({
      username: raw.username.trim(),
      email: raw.email.trim(),
      password: raw.password,
      firstName: raw.firstName.trim() || null,
      lastName: raw.lastName.trim() || null,
    }).subscribe({
      next: () => void this.router.navigateByUrl(this.targetUrl()),
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.error.set(this.messageFor(err));
      },
    });
  }

  private messageFor(err: HttpErrorResponse): string {
    const body = err.error as Partial<ErrorResponse> | undefined;
    // 409 — USERNAME_ALREADY_EXISTS / EMAIL_ALREADY_EXISTS, сервер уже дал текст.
    if (err.status === 409) return body?.message ?? 'Username or email already exists.';
    if (err.status === 0) return 'Server is unavailable.';
    return body?.message ?? `Registration failed (${err.status}).`;
  }

  private targetUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') ? url : '/projects';
  }
}
