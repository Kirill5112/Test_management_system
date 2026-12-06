import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/**
 * Тонкая обёртка над `MatSnackBar` для коротких подтверждений успешных
 * мутаций. Ошибки по-прежнему показывает интерсептор — здесь только успех.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);

  success(message: string): void {
    this.snackBar.open(message, 'OK', { duration: 3000 });
  }
}
