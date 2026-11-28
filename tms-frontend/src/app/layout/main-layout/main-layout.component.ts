import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive,
    MatSidenavModule, MatToolbarModule, MatListModule, MatIconModule,
  ],
  template: `
    <mat-sidenav-container class="app-container">
      <mat-sidenav mode="side" opened class="app-sidenav">
        <mat-toolbar>TMS</mat-toolbar>
        <mat-nav-list>
          <a mat-list-item routerLink="/projects" routerLinkActive="active">
            <mat-icon matListItemIcon>folder</mat-icon>
            <span matListItemTitle>Projects</span>
          </a>
        </mat-nav-list>

        <div class="nav-section">Administration</div>
        <mat-nav-list>
          <!-- Users появятся в волне 1 (нужен гэп Б-1/Б-2 на бэкенде). -->
          <a mat-list-item class="disabled" aria-disabled="true">
            <mat-icon matListItemIcon>people</mat-icon>
            <span matListItemTitle>Users</span>
            <span matListItemMeta class="soon">soon</span>
          </a>
        </mat-nav-list>
      </mat-sidenav>

      <mat-sidenav-content class="app-content">
        <mat-toolbar color="primary">TMS</mat-toolbar>
        <div class="page">
          <router-outlet />
        </div>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: [`
    .app-container { height: 100vh; }
    .app-sidenav { width: 240px; }
    .app-content { display: flex; flex-direction: column; }
    .page { padding: 24px; flex: 1; overflow: auto; }
    .active { background: rgba(63, 81, 181, 0.12); }

    .nav-section {
      padding: 16px 16px 4px;
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: rgba(0, 0, 0, 0.54);
    }

    .disabled {
      opacity: 0.5;
      pointer-events: none;
    }

    .soon {
      font-size: 11px;
      color: rgba(0, 0, 0, 0.54);
    }
  `],
})
export class MainLayoutComponent {}
