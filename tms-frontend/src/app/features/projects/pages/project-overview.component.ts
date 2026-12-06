import { Component, computed, effect, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Observable, take } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { ProjectContextStore } from '../project-shell/project-context.store';
import { TestRunService } from '../../../core/api/test-run.service';
import { BugReportService } from '../../../core/api/bug-report.service';
import { TestSuiteService } from '../../../core/api/test-suite.service';
import { TestCaseService } from '../../../core/api/test-case.service';
import { UserDirectoryService } from '../../../core/api/user-directory.service';
import { PageResponse } from '../../../core/models/page-response.model';

/** `null` — счётчик не удалось загрузить (показываем «—»). */
type Counter = number | null;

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
            <dt>Owner</dt><dd>{{ ownerName() }}</dd>
            <dt>Created at</dt><dd>{{ p.createdAt | date: 'medium' }}</dd>
            <dt>Updated at</dt><dd>{{ p.updatedAt | date: 'medium' }}</dd>
          </dl>
        </mat-card-content>
      </mat-card>

      <div class="stats">
        <div class="stat">
          <span class="value">{{ runs() ?? '—' }}</span>
          <span class="label">Test runs</span>
        </div>
        <div class="stat">
          <span class="value">{{ openBugs() ?? '—' }}</span>
          <span class="label">Open bugs</span>
        </div>
        <div class="stat">
          <span class="value">{{ suites() ?? '—' }}</span>
          <span class="label">Test suites</span>
        </div>
        <div class="stat">
          <span class="value">{{ cases() ?? '—' }}</span>
          <span class="label">Test cases</span>
        </div>
      </div>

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

    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 16px;
    }

    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      min-width: 120px;
      padding: 12px 16px;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 4px;
    }

    .stat .value {
      font-size: 1.75rem;
      font-weight: 500;
      line-height: 1.2;
    }

    .stat .label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: rgba(0, 0, 0, 0.6);
    }

    .quick-links {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `],
})
export class ProjectOverviewComponent implements OnInit {
  private readonly context = inject(ProjectContextStore);
  private readonly testRunApi = inject(TestRunService);
  private readonly bugApi = inject(BugReportService);
  private readonly suiteApi = inject(TestSuiteService);
  private readonly caseApi = inject(TestCaseService);
  private readonly userDirectory = inject(UserDirectoryService);

  readonly project = this.context.project;
  readonly canEditProject = this.context.canEditProject;
  readonly canViewProject = this.context.canViewProject;
  readonly canViewMembers = this.context.canViewMembers;

  readonly runs = signal<Counter>(null);
  readonly openBugs = signal<Counter>(null);
  readonly suites = signal<Counter>(null);
  readonly cases = signal<Counter>(null);

  /** Подтягивает профиль владельца, чтобы не показывать UUID. */
  private readonly resolveOwner = effect(() => {
    const project = this.project();
    if (project) this.userDirectory.resolve([project.ownerId]);
  });

  readonly ownerName = computed(() => {
    const project = this.project();
    return project ? this.userDirectory.displayName(project.ownerId) : '—';
  });

  ngOnInit(): void {
    const projectId = this.context.projectId();
    if (!projectId) return;

    // size: 1 — из ответа используется только totalElements.
    this.count(this.testRunApi.list({ projectId, page: 0, size: 1 }), this.runs);
    this.count(this.bugApi.list({ projectId, status: 'OPEN', page: 0, size: 1 }), this.openBugs);
    this.count(this.suiteApi.list({ projectId, page: 0, size: 1 }), this.suites);
    this.count(this.caseApi.list({ projectId, page: 0, size: 1 }), this.cases);
  }

  private count(
    request: Observable<PageResponse<unknown>>,
    target: WritableSignal<Counter>,
  ): void {
    request.pipe(take(1)).subscribe({
      next: (page) => target.set(page.totalElements),
      error: () => target.set(null),
    });
  }
}
