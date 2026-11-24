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
    component: RouteStatus,
    title: 'Sign-in | SoloMate',
    data: {
      heading: 'Welcome to SoloMate',
      message:
        'Sign-in is currently unavailable. Authentication integration is pending.',
    },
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