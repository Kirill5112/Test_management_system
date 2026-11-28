import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <div class="status-page">
      <mat-icon class="icon">lock</mat-icon>
      <h1>403 — Access denied</h1>
      <p class="muted">You do not have access to this project or action.</p>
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
export class ForbiddenComponent {}
