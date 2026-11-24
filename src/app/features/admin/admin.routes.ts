import type { Routes } from '@angular/router';
import { RouteStatus } from '../../shared/components/route-status/route-status';

// Feature ownership: System Administration developer (Jeni).
// Replace the reserved entry during assigned feature development.

export const adminRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: RouteStatus,
    data: {
      heading: 'Administration workspace',
      message: 'Administration features are not available yet.',
    },
  },
  {
    path: '**',
    component: RouteStatus,
    data: {
      heading: 'Page not found',
      message: 'The requested administration page is unavailable.',
    },
  },
];