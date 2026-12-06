import { Component, DestroyRef, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProjectContextStore } from '../project-shell/project-context.store';
import { ProjectsActions } from '../store/projects.actions';
import { ConfirmService } from '../../../shared/confirm/confirm.service';

@Component({
  selector: 'app-project-settings',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatButtonModule, MatDialogModule, MatCardModule,
    MatFormFieldModule, MatInputModule, MatSelectModule,
  ],
  template: `
    <h2 class="page-title">Settings</h2>

    @if (!canWrite()) {
      <p class="notice">
        Project is <strong>ARCHIVED</strong> — runs and results are read-only.
        Change the status to ACTIVE to re-enable them.
      </p>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Key</mat-label>
        <input matInput formControlName="key" />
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

      <mat-form-field>
        <mat-label>Status</mat-label>
        <mat-select formControlName="status">
          <mat-option value="ACTIVE">ACTIVE</mat-option>
          <mat-option value="ARCHIVED">ARCHIVED</mat-option>
        </mat-select>
      </mat-form-field>

      <div class="actions">
        <button mat-flat-button color="primary" [disabled]="form.invalid">
          Save
        </button>
        <span class="spacer"></span>
        <button
          mat-stroked-button
          color="warn"
          type="button"
          (click)="remove()">
          Delete project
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
      align-items: center;
      gap: 8px;
    }

    .spacer {
      flex: 1;
    }

    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
    }
  `],
})
export class ProjectSettingsComponent {
  private readonly context = inject(ProjectContextStore);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly confirmService = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canWrite = this.context.canWrite;

  readonly form = inject(FormBuilder).nonNullable.group({
    key: ['', [Validators.required]],
    name: ['', [Validators.required, Validators.maxLength(255)]],
    description: [null as string | null],
    status: ['ACTIVE' as 'ACTIVE' | 'ARCHIVED', [Validators.required]],
  });

  constructor() {
    const project = this.context.project();
    if (project) {
      this.form.patchValue({
        key: project.key,
        name: project.name,
        description: project.description,
        status: project.status,
      });
    }
    // key иммутабелен — в update уходит текущее значение, но менять его нельзя.
    this.form.controls.key.disable();

    this.actions$
      .pipe(ofType(ProjectsActions.updateSuccess), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ project }) => {
        this.context.setProject(project);
        this.snackBar.open('Project saved', 'OK', { duration: 3000 });
      });

    this.actions$
      .pipe(ofType(ProjectsActions.deleteSuccess), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.router.navigate(['/projects']);
      });
  }

  submit(): void {
    const project = this.context.project();
    if (!project || this.form.invalid) return;

    const raw = this.form.getRawValue();
    this.store.dispatch(ProjectsActions.update({
      id: project.id,
      body: {
        key: project.key,
        name: raw.name,
        description: raw.description,
        status: raw.status,
      },
    }));
  }

  remove(): void {
    const project = this.context.project();
    if (!project) return;

    this.confirmService
      .confirm({
        title: 'Delete project',
        message: `Delete project "${project.name}"?`,
        confirmLabel: 'Delete',
        danger: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (accepted) {
          this.store.dispatch(ProjectsActions.delete({ id: project.id }));
        }
      });
  }
}
