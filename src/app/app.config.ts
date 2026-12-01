import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { AUTH_TRANSPORT } from './core/services/auth-transport';
import { HttpAuthTransport } from './core/services/http-auth-transport';
import { AuthKeepAlive } from './core/services/auth-keep-alive';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch(), withInterceptors([jwtInterceptor])),
    { provide: AUTH_TRANSPORT, useExisting: HttpAuthTransport },
    provideAppInitializer(() => {
      inject(AuthKeepAlive);
    }),
  ],
};
