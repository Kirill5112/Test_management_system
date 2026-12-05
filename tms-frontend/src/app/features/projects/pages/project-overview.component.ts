import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { ProjectContextStore } from '../project-shell/project-context.store';

@Component({
  selector: 'app-project-overview',
  standalone: true,
  imports: [DatePipe, RouterLink, MatButtonModule, MatCardModule, MatIconModule],
  template: `
    @if (project(); as p) {
      @if (p.status === 'ARCHIVED') {
        <p class="notice">
          Project is <strong>ARCHIVED</strong> — write operations are disabled.
        </p>
      }

      <mat-card>
        <mat-card-content>
          <dl class="props">
            <dt>Key</dt><dd><code>{{ p.key }}</code></dd>
            <dt>Name</dt><dd>{{ p.name }}</dd>
            <dt>Status</dt><dd>{{ p.status }}</dd>
            <dt>Description</dt><dd>{{ p.description || '—' }}</dd>
            <dt>Owner</dt><dd><code>{{ p.ownerId }}</code></dd>
            <dt>Created at</dt><dd>{{ p.createdAt | date: 'medium' }}</dd>
            <dt>Updated at</dt><dd>{{ p.updatedAt | date: 'medium' }}</dd>
          </dl>
        </mat-card-content>
      </mat-card>

      <div class="quick-links">
        <a mat-stroked-button routerLink="../runs">
          <mat-icon>play_circle</mat-icon>
          Test runs
        </a>
        @if (canViewProject()) {
          <a mat-stroked-button routerLink="../bugs">
            <mat-icon>bug_report</mat-icon>
            Bug reports
          </a>
          <a mat-stroked-button routerLink="../suites">
            <mat-icon>account_tree</mat-icon>
            Test suites
          </a>
          <a mat-stroked-button routerLink="../cases">
            <mat-icon>fact_check</mat-icon>
            All test cases
          </a>
        }
        @if (canViewMembers()) {
          <a mat-stroked-button routerLink="../members">
            <mat-icon>group</mat-icon>
            Members
          </a>
        }
        @if (canEditProject()) {
          <a mat-stroked-button routerLink="../settings">
            <mat-icon>settings</mat-icon>
            Settings
          </a>
        }
      </div>
    }
  `,
  styles: [`
    .notice {
      padding: 8px 12px;
      border-radius: 4px;
      background: rgba(255, 193, 7, 0.16);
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

    .quick-links {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `],
})
export class ProjectOverviewComponent {
  private readonly context = inject(ProjectContextStore);

  readonly project = this.context.project;
  readonly canEditProject = this.context.canEditProject;
  readonly canViewProject = this.context.canViewProject;
  readonly canViewMembers = this.context.canViewMembers;
}
