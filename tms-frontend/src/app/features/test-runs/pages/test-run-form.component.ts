import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { take } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { TestRunService } from '../../../core/api/test-run.service';
import { TestRunActions } from '../store/test-run.actions';

@Component({
  selector: 'app-test-run-form',
  standalone: true,
  imports: [
    ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule,
  ],
  template: `
    <h1>{{ isEdit ? 'Edit test run' : 'New test run' }}</h1>

    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <mat-form-field>
        <mat-label>Project ID (UUID)</mat-label>
        <input matInput formControlName="projectId" />
        @if (form.controls.projectId.hasError('required')) {
          <mat-error>Обязательное поле</mat-error>
        }
      </mat-form-field>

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

      @if (!isEdit) {
        <mat-form-field>
          <mat-label>Created by (user UUID)</mat-label>
          <input matInput formControlName="createdById" />
          @if (form.controls.createdById.hasError('required')) {
            <mat-error>Обязательное поле</mat-error>
          }
        </mat-form-field>
      }

      <div class="actions">
        <button mat-button type="button" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="form.invalid">Save</button>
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
  private readonly api = inject(TestRunService);

  readonly form = this.fb.nonNullable.group({
    projectId:    ['', [Validators.required]],
    name:         ['', [Validators.required, Validators.maxLength(255)]],
    description:  [null as string | null],
    environment:  [null as string | null, [Validators.maxLength(100)]],
    buildVersion: [null as string | null, [Validators.maxLength(100)]],
    createdById:  ['', [Validators.required]],
  });

  get isEdit(): boolean {
    return this.route.snapshot.paramMap.has('id');
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      // projectId / createdById — иммутабельны, в update не отправляем
      this.form.controls.projectId.disable();
      this.form.controls.createdById.disable();
      this.api.getById(id).pipe(take(1)).subscribe(r => {
        this.form.patchValue({
          projectId: r.projectId,
          name: r.name,
          description: r.description,
          environment: r.environment,
          buildVersion: r.buildVersion,
          createdById: r.createdById,
        });
      });
    }
  }

  submit(): void {
    if (this.form.invalid) return;
    const raw = this.form.getRawValue();
    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.store.dispatch(TestRunActions.update({
        id,
        request: {
          name: raw.name,
          description: raw.description,
          environment: raw.environment,
          buildVersion: raw.buildVersion,
        },
      }));
    } else {
      this.store.dispatch(TestRunActions.create({
        request: {
          projectId: raw.projectId,
          name: raw.name,
          description: raw.description,
          environment: raw.environment,
          buildVersion: raw.buildVersion,
          createdById: raw.createdById,
        },
      }));
    }
    this.router.navigate(['/test-runs']);
  }

  cancel(): void {
    this.router.navigate(['/test-runs']);
  }
}
