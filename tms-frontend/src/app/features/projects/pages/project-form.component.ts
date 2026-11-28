import { Component, DestroyRef, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { ProjectsActions } from '../store/projects.actions';

@Component({
  selector: 'app-project-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule,
  ],
  template: `
    <h1>New project</h1>

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Key</mat-label>
        <input matInput formControlName="key" maxlength="20" />
        @if (form.controls.key.hasError('pattern')) {
          <mat-error>Должно быть ^[A-Z][A-Z0-9_]&#123;1,19&#125;$</mat-error>
        }
        <mat-hint>Key is immutable</mat-hint>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput formControlName="name" maxlength="255" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Description</mat-label>
        <textarea matInput formControlName="description" rows="3"></textarea>
      </mat-form-field>

      <p class="muted">You become the project owner and a member of it.</p>

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid">Create</button>
      </div>
    </form>
  `,
  styles: [`
    .form { display: flex; flex-direction: column; max-width: 560px; gap: 12px; }
    .actions { display: flex; gap: 8px; }
  `],
})
export class ProjectFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = this.fb.nonNullable.group({
    key:         ['', [Validators.required, Validators.pattern(/^[A-Z][A-Z0-9_]{1,19}$/)]],
    name:        ['', [Validators.required]],
    description: [null as string | null],
  });

  submit(): void {
    if (this.form.invalid) return;

    this.actions$
      .pipe(
        ofType(ProjectsActions.createSuccess),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ project }) => {
        void this.router.navigate(['/projects', project.id, 'overview']);
      });

    this.store.dispatch(ProjectsActions.create({ body: this.form.getRawValue() }));
  }

  cancel(): void {
    void this.router.navigate(['/projects']);
  }
}
