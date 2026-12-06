import { Component, computed, input } from '@angular/core';

/**
 * Replaces <mat-progress-spinner> in list/detail screens during loading.
 * Usage:
 *   <app-list-skeleton />           — default 6 lines
 *   <app-list-skeleton [rows]="3" /> — 3 lines
 *   <app-list-skeleton [block]="true" /> — single block card
 */
@Component({
  selector: 'app-list-skeleton',
  standalone: true,
  template: `
    @if (block()) {
      <div class="skeleton-block"></div>
    } @else {
      @for (slot of slots(); track $index) {
        <div class="skeleton-line"></div>
      }
    }
  `,
  styles: [`
    :host {
      display: block;
      padding: 0 16px 16px;
    }
  `]
})
export class ListSkeletonComponent {
  rows = input<number>(6);
  block = input(false);

  protected readonly slots = computed(() => Array.from({ length: this.rows() }));
}
