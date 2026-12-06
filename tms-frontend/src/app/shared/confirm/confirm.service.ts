import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, first } from 'rxjs';
import { ConfirmDialogComponent } from './confirm-dialog.component';

/**
 * Универсальное подтверждение через MatDialog.
 * Заменяет нативный `confirm()` в девяти экранных местах.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  /**
   * Открывает диалог подтверждения.
   *
   * @param params — заголовок, сообщение, метка кнопки подтверждения,
   *                 `danger: true` для красной кнопки (уничтожающие действия).
   * @returns `true` при подтверждении, `false` при отмене или закрытии.
   */
  confirm(params: {
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
  }): Observable<boolean> {
    return this.dialog
      .open(ConfirmDialogComponent, {
        width: '420px',
        maxWidth: '90vw',
        data: params,
      })
      .afterClosed()
      .pipe(first());
  }
}
