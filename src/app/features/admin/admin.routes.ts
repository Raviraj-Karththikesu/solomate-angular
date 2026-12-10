import type { Routes } from '@angular/router';
import { AdminLayout } from '../../layouts/admin-layout/admin-layout';
import { RouteStatus } from '../../shared/components/route-status/route-status';

export const adminRoutes: Routes = [
  {
    path: '',
    component: AdminLayout,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Dashboard | SoloMate',
        loadComponent: () =>
          import('./dashboard/admin-dashboard').then(m => m.AdminDashboard),
      },
      {
        path: 'users/:userId',
        title: 'User Details | SoloMate',
        loadComponent: () =>
          import('./users/admin-user-details').then(m => m.AdminUserDetails),
      },
      {
        path: 'providers/:id',
        title: 'Provider Details | SoloMate',
        loadComponent: () => import('./providers/admin-provider-details').then(m => m.AdminProviderDetails),
      },
      {
        path: 'providers',
        title: 'Service Provider Management | SoloMate',
        loadComponent: () => import('./providers/admin-providers').then(m => m.AdminProviders),
      },
      {
        path: 'listings',
        title: 'Listing Review | SoloMate',
        loadComponent: () => import('./listings/admin-listings').then(m => m.AdminListings),
      },
      {
        path: 'support',
        title: 'Support Chat | SoloMate',
        loadComponent: () => import('./support/admin-support').then(m => m.AdminSupport),
      },
      {
        path: 'reports/:id',
        title: 'Report Details | SoloMate',
        loadComponent: () =>
          import('./reports/admin-report-details').then(m => m.AdminReportDetails),
      },
      {
        path: 'reports',
        title: 'Report Management | SoloMate',
        loadComponent: () => import('./reports/admin-reports').then(m => m.AdminReports),
      },
      {
        path: 'categories/new',
        title: 'Create Service Category | SoloMate',
        loadComponent: () =>
          import('./categories/admin-category-details').then(m => m.AdminCategoryDetails),
      },
      {
        path: 'categories/:id',
        title: 'Category Details | SoloMate',
        loadComponent: () =>
          import('./categories/admin-category-details').then(m => m.AdminCategoryDetails),
      },
      {
        path: 'categories',
        title: 'Service Category Management | SoloMate',
        loadComponent: () =>
          import('./categories/admin-categories').then(m => m.AdminCategories),
      },
      {
        path: 'places',
        title: 'Place Management | SoloMate',
        loadComponent: () => import('./places/admin-places').then(m => m.AdminPlaces),
      },
      {
        path: 'help',
        title: 'Help Me Monitor | SoloMate',
        loadComponent: () => import('./help/admin-help').then(m => m.AdminHelp),
      },
      {
        path: 'announcements',
        title: 'Announcements | SoloMate',
        loadComponent: () => import('./announcements/admin-announcements').then(m => m.AdminAnnouncements),
      },
      {
        path: 'audit',
        title: 'Audit Logs | SoloMate',
        loadComponent: () => import('./audit/admin-audit').then(m => m.AdminAudit),
      },
      {
        path: 'users',
        title: 'User Management | SoloMate',
        loadComponent: () =>
          import('./users/admin-users').then(m => m.AdminUsers),
      },
      {
        path: 'dashboard',
        title: 'Dashboard | SoloMate',
        loadComponent: () => import('./dashboard/admin-dashboard').then(m => m.AdminDashboard),
      },
    ],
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
