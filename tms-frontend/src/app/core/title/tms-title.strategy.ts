import { Injectable, inject } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Title } from '@angular/platform-browser';

/**
 * Единый формат заголовка вкладки: `TMS · <title маршрута>`.
 * Маршруты объявляют только короткий `title` («Projects», «Test runs»),
 * префикс добавляется здесь один раз.
 */
@Injectable({ providedIn: 'root' })
export class TmsTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const routeTitle = this.buildTitle(snapshot);
    this.title.setTitle(routeTitle ? `TMS · ${routeTitle}` : 'TMS');
  }
}
