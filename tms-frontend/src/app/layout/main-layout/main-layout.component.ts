import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive,
    MatSidenavModule, MatToolbarModule, MatListModule, MatIconModule, MatButtonModule,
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

        @if (isAdmin()) {
          <div class="nav-section">Administration</div>
          <mat-nav-list>
            <a mat-list-item routerLink="/administration/users" routerLinkActive="active">
              <mat-icon matListItemIcon>people</mat-icon>
              <span matListItemTitle>Users</span>
            </a>
          </mat-nav-list>
        }
      </mat-sidenav>

      <mat-sidenav-content class="app-content">
        <mat-toolbar color="primary">
          <span class="spacer"></span>
          @if (user(); as current) {
            <span class="user-name">{{ current.username }}</span>
            <span class="user-role">{{ current.role }}</span>
          }
          <button mat-icon-button type="button" aria-label="Sign out" (click)="logout()">
            <mat-icon>logout</mat-icon>
          </button>
        </mat-toolbar>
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

    .spacer { flex: 1 1 auto; }

    .user-name { font-size: 14px; margin-right: 8px; }

    .user-role {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.75;
      margin-right: 8px;
    }

    .nav-section {
      padding: 16px 16px 4px;
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: rgba(0, 0, 0, 0.54);
    }
  `],
})
export class MainLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Профиль текущего пользователя (снимок из сессии). */
  readonly user = this.auth.user;

  /** Секция Administration — только глобальному ADMIN. */
  readonly isAdmin = computed(() => this.auth.globalRole() === 'ADMIN');

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
