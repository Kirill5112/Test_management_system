import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { ProjectContextStore } from './project-context.store';

/**
 * Обёртка проектных экранов: шапка проекта + локальная навигация + outlet.
 * `ProjectContextStore` предоставляется маршрутом `:projectId`.
 */
@Component({
  selector: 'app-project-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatChipsModule, MatIconModule],
  template: `
    @if (project(); as p) {
      <header class="project-header">
        <div class="identity">
          <span class="key">{{ p.key }}</span>
          <h1 class="name">{{ p.name }}</h1>
          <mat-chip [highlighted]="p.status === 'ACTIVE'">{{ p.status }}</mat-chip>
        </div>

        <nav class="project-nav">
          <a mat-button routerLink="overview" routerLinkActive="active">
            <mat-icon>info</mat-icon>
            Overview
          </a>
          <a mat-button routerLink="runs" routerLinkActive="active">
            <mat-icon>play_circle</mat-icon>
            Runs
          </a>
          @if (canViewProject()) {
            <a mat-button routerLink="bugs" routerLinkActive="active">
              <mat-icon>bug_report</mat-icon>
              Bugs
            </a>
          }
          @if (canViewProject()) {
            <a mat-button routerLink="suites" routerLinkActive="active">
              <mat-icon>account_tree</mat-icon>
              Suites
            </a>
          }
          @if (canViewMembers()) {
            <a mat-button routerLink="members" routerLinkActive="active">
              <mat-icon>group</mat-icon>
              Members
            </a>
          }
          @if (canEditProject()) {
            <a mat-button routerLink="settings" routerLinkActive="active">
              <mat-icon>settings</mat-icon>
              Settings
            </a>
          }
        </nav>
      </header>
    }

    <div class="project-content">
      <router-outlet />
    </div>
  `,
  styles: [`
    .project-header {
      margin-bottom: 24px;
    }

    .identity {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .key {
      font-family: 'Roboto Mono', ui-monospace, monospace;
      font-size: 13px;
      padding: 2px 8px;
      border-radius: 4px;
      background: rgba(63, 81, 181, 0.12);
      color: #3f51b5;
    }

    .name {
      margin: 0;
      font-size: 24px;
    }

    .project-nav {
      display: flex;
      gap: 4px;
      margin-top: 12px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.12);
    }

    .project-nav a {
      border-radius: 0;
    }

    .project-nav a.active {
      background: rgba(63, 81, 181, 0.12);
      box-shadow: inset 0 -2px 0 #3f51b5;
    }
  `],
})
export class ProjectShellComponent {
  private readonly context = inject(ProjectContextStore);

  readonly project = this.context.project;
  readonly canEditProject = this.context.canEditProject;
  readonly canViewProject = this.context.canViewProject;
  readonly canViewMembers = this.context.canViewMembers;
}
