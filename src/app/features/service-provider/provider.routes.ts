import type { Routes } from '@angular/router';

import { ProviderLayout }
  from '../../layouts/provider-layout/provider-layout';

import { RouteStatus }
  from '../../shared/components/route-status/route-status';

import { ProviderDashboard }
  from './pages/dashboard/dashboard';

import { BusinessProfile }
  from './pages/business-profile/business-profile';

import { BusinessSetup }
  from './pages/business-setup/business-setup';



import { ProviderVerification }
  from './pages/verification/verification';

import { MyListings }
  from './pages/my-listings/my-listings';

import { CreateListing }
  from './pages/create-listing/create-listing';

import { EditListing }
  from './pages/edit-listing/edit-listing';

import { ListingDetails }
  from './pages/listing-details/listing-details';

import { AccountSettings }
  from './pages/account-settings/account-settings';

import { ProviderNotifications }
  from './pages/notifications/notifications';

import { ProviderMessages }
  from './pages/messages/messages';

export const providerRoutes: Routes = [
  {
    path: '',
    component: ProviderLayout,
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: ProviderDashboard,
        title: 'Dashboard | SoloMate'
      },
      {
        path: 'business-profile/setup',
        component: BusinessSetup,
        title: 'Business Setup | SoloMate'
      },
      {
        path: 'business-profile',
        component: BusinessProfile,
        title: 'Business Profile | SoloMate'
      },
      {
        path: 'verification',
        component: ProviderVerification,
        title: 'Business Verification | SoloMate'
      },
      {
        path: 'my-listings',
        component: MyListings,
        title: 'My Listings | SoloMate'
      },
      {
        path: 'my-listings/create',
        component: CreateListing,
        title: 'Create New Listing | SoloMate'
      },
      {
        path: 'my-listings/:listingId/edit',
        component: EditListing,
        title: 'Edit Listing | SoloMate'
      },
      {
        path: 'my-listings/:listingId',
        component: ListingDetails,
        title: 'Listing Details | SoloMate'
      },
      {
        path: 'account-settings',
        component: AccountSettings,
        title: 'Account Settings | SoloMate'
      },
      {
        path: 'notifications',
        component: ProviderNotifications,
        title: 'Notifications | SoloMate'
      },
      {
        path: 'messages',
        component: ProviderMessages,
        title: 'Messages | SoloMate'
      },
      {
        path: 'messages/:connectionId',
        component: ProviderMessages,
        title: 'Messages | SoloMate'
      },
      {
        path: '**',
        component: RouteStatus,
        data: {
          heading: 'Page not found',
          message: 'The requested provider page is unavailable.'
        }
      }
    ]
  }
];
