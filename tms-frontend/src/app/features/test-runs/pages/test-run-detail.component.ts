import { Component, OnInit, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TestRunActions } from '../store/test-run.actions';
import {
  selectSelectedTestRun,
  selectTestRunLoading,
} from '../store/test-run.selectors';

@Component({
  selector: 'app-test-run-detail',
  standalone: true,
  imports: [
    AsyncPipe, DatePipe, RouterLink,
    MatButtonModule, MatIconModule, MatCardModule,
    MatChipsModule, MatProgressSpinnerModule,
  ],
  template: `
    @if (loading$ | async) {
      <mat-progress-spinner mode="indeterminate" diameter="40" />
    }

    @if (run$ | async; as run) {
      <div class="header">
        <h1>{{ run.name }}</h1>
        <mat-chip [highlighted]="run.status === 'IN_PROGRESS'">{{ run.status }}</mat-chip>
      </div>

      <div class="actions">
        @if (run.status === 'CREATED') {
          <button mat-flat-button color="primary" (click)="start(run.id)">
            <mat-icon>play_arrow</mat-icon> Start
          </button>
          <a mat-stroked-button [routerLink]="['edit']">
            <mat-icon>edit</mat-icon> Edit
          </a>
        }
        @if (run.status === 'IN_PROGRESS') {
          <button mat-flat-button color="primary" (click)="complete(run.id)">
            <mat-icon>check</mat-icon> Complete
          </button>
        }
        @if (run.status === 'CREATED' || run.status === 'IN_PROGRESS') {
          <button mat-stroked-button color="warn" (click)="abort(run.id)">
            <mat-icon>stop</mat-icon> Abort
          </button>
        }
        <a mat-stroked-button [routerLink]="['/test-results']" [queryParams]="{ testRunId: run.id }">
          <mat-icon>check_circle</mat-icon> Results
        </a>
        <a mat-button routerLink="/test-runs">
          <mat-icon>arrow_back</mat-icon> Back
        </a>
      </div>

      <mat-card>
        <mat-card-content>
          <dl class="props">
            <dt>ID</dt><dd><code>{{ run.id }}</code></dd>
            <dt>Project ID</dt><dd><code>{{ run.projectId }}</code></dd>
            <dt>Description</dt><dd>{{ run.description ?? '—' }}</dd>
            <dt>Environment</dt><dd>{{ run.environment ?? '—' }}</dd>
            <dt>Build version</dt><dd>{{ run.buildVersion ?? '—' }}</dd>
            <dt>Created by</dt><dd><code>{{ run.createdById }}</code></dd>
            <dt>Created at</dt><dd>{{ run.createdAt | date: 'medium' }}</dd>
            <dt>Started at</dt><dd>{{ run.startedAt ? (run.startedAt | date: 'medium') : '—' }}</dd>
            <dt>Finished at</dt><dd>{{ run.finishedAt ? (run.finishedAt | date: 'medium') : '—' }}</dd>
          </dl>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: [`
    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }

    .actions {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }

    .props {
      display: grid;
      grid-template-columns: 160px 1fr;
      row-gap: 8px;
      margin: 0;
    }

    .props dt {
      font-weight: 500;
      color: rgba(0, 0, 0, 0.6);
    }

    .props dd {
      margin: 0;
    }
  `],
})
export class TestRunDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(Store);

  readonly run$ = this.store.select(selectSelectedTestRun);
  readonly loading$ = this.store.select(selectTestRunLoading);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.store.dispatch(TestRunActions.loadOne({ id }));
    }
  }

  start(id: string): void {
    this.store.dispatch(TestRunActions.start({ id }));
  }

  complete(id: string): void {
    this.store.dispatch(TestRunActions.complete({ id }));
  }

  abort(id: string): void {
    this.store.dispatch(TestRunActions.abort({ id }));
  }
}
