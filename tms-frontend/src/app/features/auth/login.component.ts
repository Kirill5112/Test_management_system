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

/**
 * Вне `MainLayout`: у неаутентифицированного пользователя нет ни сайдбара,
 * ни тулбара. Ошибки 401 показывает сама форма (интерсептор их не snackbar'ит).
 */
@Component({
  selector: 'app-login',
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
          <mat-card-title>Sign in to TMS</mat-card-title>
        </mat-card-header>

        <mat-card-content>
          <form [formGroup]="form" (ngSubmit)="submit()" class="auth-form">
            <mat-form-field>
              <mat-label>Username</mat-label>
              <input matInput formControlName="username" maxlength="50" autocomplete="username" />
              @if (form.controls.username.hasError('required') && form.controls.username.touched) {
                <mat-error>Username is required</mat-error>
              }
            </mat-form-field>

            <mat-form-field>
              <mat-label>Password</mat-label>
              <input matInput type="password" formControlName="password" autocomplete="current-password" />
              @if (form.controls.password.hasError('required') && form.controls.password.touched) {
                <mat-error>Password is required</mat-error>
              }
            </mat-form-field>

            @if (error(); as message) {
              <p class="auth-error" role="alert">{{ message }}</p>
            }

            <button mat-flat-button color="primary" [disabled]="form.invalid || submitting()">
              @if (submitting()) {
                <mat-progress-spinner mode="indeterminate" diameter="20" />
              } @else {
                Sign in
              }
            </button>
          </form>
        </mat-card-content>

        <mat-card-actions>
          <span class="auth-hint">No account?</span>
          <a mat-button routerLink="/register">Create one</a>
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
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.maxLength(50)]],
    password: ['', [Validators.required]],
  });

  ngOnInit(): void {
    // Уже залогинен — форма не нужна.
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl(this.targetUrl());
    }
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    this.submitting.set(true);
    this.error.set(null);

    const { username, password } = this.form.getRawValue();
    this.auth.login({ username: username.trim(), password }).subscribe({
      next: () => void this.router.navigateByUrl(this.targetUrl()),
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.error.set(this.messageFor(err));
      },
    });
  }

  private messageFor(err: HttpErrorResponse): string {
    if (err.status === 401) return 'Invalid username or password.';
    if (err.status === 0) return 'Server is unavailable.';
    return (err.error as Partial<ErrorResponse> | undefined)?.message
      ?? `Sign in failed (${err.status}).`;
  }

  /** `returnUrl` — только внутренний путь (защита от open redirect). */
  private targetUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') ? url : '/projects';
  }
}
