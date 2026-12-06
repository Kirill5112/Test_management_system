import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Единое пустое состояние для списков: иконка + заголовок + подсказка.
 * Кнопка действия (если нужна) — через `<ng-content>`.
 *
 * Разные тексты для «пусто совсем» и «не совпало с фильтрами» —
 * задаются через `title`/`hint` из компонента-родителя.
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="empty-state">
      @if (icon()) {
        <mat-icon class="icon">{{ icon() }}</mat-icon>
      }
      <p class="title">{{ title() }}</p>
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
      <ng-content />
    </div>
  `,
  styles: [`
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 32px 16px;
      text-align: center;
    }

    .empty-state .icon {
      font-size: 48px;
      width: 48px;
      height: 48px;
      color: rgba(0, 0, 0, 0.26);
    }

    .empty-state .title {
      margin: 0;
      font-size: 1rem;
      font-weight: 500;
      color: rgba(0, 0, 0, 0.6);
    }

    .empty-state .hint {
      margin: 0;
      font-size: 0.875rem;
      color: rgba(0, 0, 0, 0.38);
    }
  `],
})
export class EmptyStateComponent {
  readonly icon = input<string>('');
  readonly title = input.required<string>();
  readonly hint = input<string>('');
}
