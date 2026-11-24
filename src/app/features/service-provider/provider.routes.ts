import type { Routes } from '@angular/router';
import { RouteStatus } from '../../shared/components/route-status/route-status';

// Feature ownership: Service Provider developer (Vimaltan).
// Replace the reserved entry during assigned feature development.

export const providerRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: RouteStatus,
    data: {
      heading: 'Service Provider workspace',
      message: 'Service Provider features are not available yet.',
    },
  },
  {
    path: '**',
    component: RouteStatus,
    data: {
      heading: 'Page not found',
      message: 'The requested provider page is unavailable.',
    },
  },
];