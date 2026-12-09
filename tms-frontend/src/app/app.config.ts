import { ApplicationConfig, isDevMode } from '@angular/core';
import { TitleStrategy, provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideStore } from '@ngrx/store';
import { provideStoreDevtools } from '@ngrx/store-devtools';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { TmsTitleStrategy } from './core/title/tms-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    // Заголовок вкладки — «TMS · <title маршрута>» в одном месте.
    { provide: TitleStrategy, useClass: TmsTitleStrategy },
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
    // Angular Material 22 не требует @angular/animations — анимации на CSS/WAAPI.
    // Feature-сторы подключаются через provideState в route-level providers.
    provideStore({}),
    provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() }),
  ],
};
