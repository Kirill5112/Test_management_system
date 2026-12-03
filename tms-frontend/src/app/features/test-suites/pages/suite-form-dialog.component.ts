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
import { TestSuite } from '../../../core/models/test-suite.model';
import { TestSuiteActions } from '../store/test-suite.actions';

export interface SuiteFormDialogData {
  projectId: string;
  /** Все наборы проекта — для выбора родителя. */
  suites: TestSuite[];
  parentSuiteId?: string | null;
  suite?: TestSuite;
}

@Component({
  selector: 'app-suite-form-dialog',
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
    <h2 mat-dialog-title>{{ isEdit ? 'Edit suite' : 'New suite' }}</h2>

    <mat-dialog-content>
      <form [formGroup]="form" class="form">
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" maxlength="255" />
          @if (form.controls.name.hasError('required')) {
            <mat-error>Обязательное поле</mat-error>
          }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Parent suite</mat-label>
          <mat-select formControlName="parentSuiteId">
            <mat-option [value]="null">— none (root) —</mat-option>
            @for (s of parentOptions; track s.id) {
              <mat-option [value]="s.id">{{ s.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Description</mat-label>
          <textarea matInput formControlName="description" rows="3"></textarea>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Position</mat-label>
          <input matInput type="number" formControlName="position" />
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
export class SuiteFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly dialogRef = inject(MatDialogRef<SuiteFormDialogComponent, boolean>);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<SuiteFormDialogData>(MAT_DIALOG_DATA);

  readonly submitting = signal(false);
  parentOptions: TestSuite[] = [];

  readonly form = this.fb.group({
    name: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(255)]),
    parentSuiteId: this.fb.control<string | null>(null),
    description: this.fb.control<string | null>(null),
    position: this.fb.control<number | null>(null),
  });

  get isEdit(): boolean {
    return !!this.data.suite;
  }

  ngOnInit(): void {
    // Родителем не может быть сам набор или любой его потомок (иначе 400 на сервере).
    const excluded = this.data.suite ? this.subtreeIds(this.data.suite.id) : [];
    this.parentOptions = this.data.suites.filter(s => !excluded.includes(s.id));

    const suite = this.data.suite;
    if (suite) {
      this.form.patchValue({
        name: suite.name,
        parentSuiteId: suite.parentSuiteId,
        description: suite.description,
        position: suite.position,
      });
    } else {
      this.form.patchValue({ parentSuiteId: this.data.parentSuiteId ?? null });
    }

    this.actions$
      .pipe(
        ofType(TestSuiteActions.createSuccess, TestSuiteActions.updateSuccess),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.dialogRef.close(true));

    this.actions$
      .pipe(
        ofType(TestSuiteActions.createFailure, TestSuiteActions.updateFailure),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.submitting.set(false));
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) return;

    const raw = this.form.getRawValue();
    const request = {
      name: raw.name.trim(),
      parentSuiteId: raw.parentSuiteId ?? null,
      description: raw.description?.trim() || null,
      position: raw.position == null ? null : Number(raw.position),
    };

    this.submitting.set(true);

    if (this.data.suite) {
      this.store.dispatch(TestSuiteActions.update({ id: this.data.suite.id, request }));
    } else {
      this.store.dispatch(TestSuiteActions.create({
        projectId: this.data.projectId,
        request,
      }));
    }
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  private subtreeIds(suiteId: string): string[] {
    const childrenByParent = new Map<string, string[]>();
    for (const s of this.data.suites) {
      if (!s.parentSuiteId) continue;
      const list = childrenByParent.get(s.parentSuiteId) ?? [];
      list.push(s.id);
      childrenByParent.set(s.parentSuiteId, list);
    }

    const result: string[] = [];
    const stack = [suiteId];
    while (stack.length) {
      const current = stack.pop()!;
      result.push(current);
      stack.push(...(childrenByParent.get(current) ?? []));
    }
    return result;
  }
}
