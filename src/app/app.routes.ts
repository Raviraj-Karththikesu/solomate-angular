import type { Routes } from '@angular/router';

import {
  authGuard,
  roleGuard,
} from './core/guards/auth.guards';

import { ROLES } from './core/models/auth.models';
import { RouteStatus } from './shared/components/route-status/route-status';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    title: 'Sign-in | SoloMate',
    loadComponent: () =>
      import('./features/auth/login-page').then((module) => module.LoginPage),
  },
  {
    path: 'admin/login',
    title: 'Administrator sign-in | SoloMate',
    data: { portal: ROLES.administrator },
    loadComponent: () =>
      import('./features/auth/login-page').then((module) => module.LoginPage),
  },
  {
    path: 'service-provider/login',
    title: 'Service provider sign-in | SoloMate',
    data: { portal: ROLES.provider },
    loadComponent: () =>
      import('./features/auth/login-page').then((module) => module.LoginPage),
  },
  {
    path: 'service-provider/register',
    title: 'Create a service provider account | SoloMate',
    loadComponent: () =>
      import('./features/auth/provider-register-page').then(
        (module) => module.ProviderRegisterPage,
      ),
  },
  {
    path: 'forgot-password',
    title: 'Reset password | SoloMate',
    loadComponent: () =>
      import('./features/auth/forgot-password-page').then(
        (module) => module.ForgotPasswordPage,
      ),
  },
  {
    path: 'admin/forgot-password',
    title: 'Reset administrator password | SoloMate',
    data: { portal: ROLES.administrator },
    loadComponent: () =>
      import('./features/auth/forgot-password-page').then(
        (module) => module.ForgotPasswordPage,
      ),
  },
  {
    path: 'service-provider/forgot-password',
    title: 'Reset service provider password | SoloMate',
    data: { portal: ROLES.provider },
    loadComponent: () =>
      import('./features/auth/forgot-password-page').then(
        (module) => module.ForgotPasswordPage,
      ),
  },
  {
    path: 'access-denied',
    component: RouteStatus,
    title: 'Access denied | SoloMate',
    data: {
      heading: 'Access denied',
      message: 'You do not have permission to access this workspace.',
      showLoginLink: true,
    },
  },
  {
    path: 'admin',
    canMatch: [authGuard, roleGuard],
    data: {
      roles: [ROLES.administrator],
      loginPath: 'admin/login',
    },
    loadChildren: () =>
      import('./features/admin/admin.routes').then(
        (module) => module.adminRoutes,
      ),
  },
  {
    path: 'service-provider',
    canMatch: [authGuard, roleGuard],
    data: {
      roles: [ROLES.provider],
      loginPath: 'service-provider/login',
    },
    loadChildren: () =>
      import('./features/service-provider/provider.routes').then(
        (module) => module.providerRoutes,
      ),
  },
  {
    path: '**',
    component: RouteStatus,
    title: 'Page not found | SoloMate',
    data: {
      heading: 'Page not found',
      message: 'The requested page does not exist.',
      showLoginLink: true,
    },
  },
];