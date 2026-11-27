import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideStore } from '@ngrx/store';
import { provideStoreDevtools } from '@ngrx/store-devtools';

import { routes } from './app.routes';
import { errorInterceptor } from './core/interceptors/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([errorInterceptor])),
    // Angular Material 22 не требует @angular/animations — анимации на CSS/WAAPI.
    // Feature-сторы подключаются через provideState в route-level providers.
    provideStore({}),
    provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() }),
  ],
};
