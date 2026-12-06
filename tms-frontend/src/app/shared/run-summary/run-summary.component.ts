import { Component, input } from '@angular/core';
import { RunSummary } from '../../core/models/run-summary.model';

@Component({
  selector: 'app-run-summary',
  standalone: true,
  template: `
    @if (summary(); as s) {
      <div class="card">
        <h3>Summary</h3>

        @if (s.total > 0) {
          <div class="dist-bar">
            <div class="seg passed" [style.width.%]="shareOf(s.passed, s.total) * 100"></div>
            <div class="seg failed" [style.width.%]="shareOf(s.failed, s.total) * 100"></div>
            <div class="seg blocked" [style.width.%]="shareOf(s.blocked, s.total) * 100"></div>
            <div class="seg skipped" [style.width.%]="shareOf(s.skipped, s.total) * 100"></div>
          </div>
        }

        <p class="meta">
          @if (s.total > 0) {
            Passed {{ s.passed }} of {{ s.total }} ({{ passRate(s) }}%)
          } @else {
            No results yet
          }
        </p>

        <div class="chips">
          <span class="chip passed">Passed {{ s.passed }}</span>
          <span class="chip failed">Failed {{ s.failed }}</span>
          <span class="chip blocked">Blocked {{ s.blocked }}</span>
          <span class="chip skipped">Skipped {{ s.skipped }}</span>
        </div>
      </div>
    }
  `,
  styles: [`
    .card {
      margin-bottom: 16px;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 4px;
      padding: 12px 16px;
    }

    .card h3 {
      margin: 0 0 8px;
      font-size: 0.875rem;
      font-weight: 500;
      color: rgba(0, 0, 0, 0.6);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .dist-bar {
      display: flex;
      height: 8px;
      border-radius: 4px;
      overflow: hidden;
      margin-bottom: 8px;
    }

    .seg { min-width: 2px; }
    .seg.passed  { background-color: #4caf50; }
    .seg.failed  { background-color: #f44336; }
    .seg.blocked { background-color: #ff9800; }
    .seg.skipped { background-color: #9e9e9e; }

    .meta {
      margin: 0 0 8px;
      font-size: 0.875rem;
      color: rgba(0, 0, 0, 0.87);
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .chip {
      font-size: 0.75rem;
      padding: 2px 8px;
      border-radius: 4px;
      border: 1px solid;
    }
    .chip.passed  { color: #2e7d32; border-color: #a5d6a7; }
    .chip.failed  { color: #c62828; border-color: #ef9a9a; }
    .chip.blocked { color: #e65100; border-color: #ffcc80; }
    .chip.skipped { color: #616161; border-color: #bdbdbd; }
  `],
})
export class RunSummaryComponent {
  readonly summary = input.required<RunSummary>();

  /** Доля статуса в общем числе, 0–1 (для ширины сегмента). */
  shareOf(count: number, total: number): number {
    return total > 0 ? count / total : 0;
  }

  /** Доля PASSED от общего числа, 0–100. */
  passRate(summary: RunSummary): number {
    return summary.total > 0 ? Math.round((summary.passed / summary.total) * 100) : 0;
  }
}
