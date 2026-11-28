import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { Actions, ofType } from '@ngrx/effects';
import { take } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { TestRunService } from '../../../core/api/test-run.service';
import { ProjectContextStore } from '../../projects/project-shell/project-context.store';
import { TestRunActions } from '../store/test-run.actions';

@Component({
  selector: 'app-test-run-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule,
  ],
  template: `
    <h1>{{ isEdit ? 'Edit test run' : 'New test run' }}</h1>

    @if (project(); as p) {
      <p class="muted">Project: <strong>{{ p.key }}</strong> — {{ p.name }}</p>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput formControlName="name" maxlength="255" />
        @if (form.controls.name.hasError('required')) {
          <mat-error>Обязательное поле</mat-error>
        }
      </mat-form-field>

      <mat-form-field>
        <mat-label>Description</mat-label>
        <textarea matInput formControlName="description" rows="3"></textarea>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Environment</mat-label>
        <input matInput formControlName="environment" maxlength="100" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Build version</mat-label>
        <input matInput formControlName="buildVersion" maxlength="100" />
      </mat-form-field>

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid || !canWrite()">
          Save
        </button>
      </div>
    </form>
  `,
  styles: [`
    .form { display: flex; flex-direction: column; max-width: 560px; gap: 12px; }
    .actions { display: flex; gap: 8px; }
  `],
})
export class TestRunFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(TestRunService);
  private readonly context = inject(ProjectContextStore);

  readonly project = this.context.project;
  readonly canWrite = this.context.canWrite;

  readonly form = this.fb.nonNullable.group({
    name:         ['', [Validators.required, Validators.maxLength(255)]],
    description:  [null as string | null],
    environment:  [null as string | null, [Validators.maxLength(100)]],
    buildVersion: [null as string | null, [Validators.maxLength(100)]],
  });

  get isEdit(): boolean {
    return this.route.snapshot.paramMap.has('runId');
  }

  ngOnInit(): void {
    const runId = this.route.snapshot.paramMap.get('runId');
    if (runId) {
      this.api.getById(runId).pipe(take(1)).subscribe(r => {
        this.form.patchValue({
          name: r.name,
          description: r.description,
          environment: r.environment,
          buildVersion: r.buildVersion,
        });
      });
    }
  }

  submit(): void {
    const projectId = this.context.projectId();
    if (!projectId || this.form.invalid || !this.canWrite()) return;

    const raw = this.form.getRawValue();
    const runId = this.route.snapshot.paramMap.get('runId');

    if (runId) {
      this.store.dispatch(TestRunActions.update({ id: runId, request: raw }));
      void this.router.navigate(['/projects', projectId, 'runs', runId]);
      return;
    }

    this.actions$
      .pipe(
        ofType(TestRunActions.createSuccess),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ run }) => {
        void this.router.navigate(['/projects', projectId, 'runs', run.id]);
      });

    this.store.dispatch(TestRunActions.create({ projectId, request: raw }));
  }

  cancel(): void {
    const projectId = this.context.projectId();
    void this.router.navigate(
      projectId ? ['/projects', projectId, 'runs'] : ['/projects'],
    );
  }
}
