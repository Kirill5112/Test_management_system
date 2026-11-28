import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <div class="status-page">
      <mat-icon class="icon">search_off</mat-icon>
      <h1>404 — Not found</h1>
      <p class="muted">The page or project you are looking for does not exist.</p>
      <a mat-flat-button color="primary" routerLink="/projects">Back to projects</a>
    </div>
  `,
  styles: [`
    .status-page {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 48px 16px;
      text-align: center;
    }

    .icon {
      font-size: 48px;
      width: 48px;
      height: 48px;
      color: rgba(0, 0, 0, 0.38);
    }
  `],
})
export class NotFoundComponent {}
