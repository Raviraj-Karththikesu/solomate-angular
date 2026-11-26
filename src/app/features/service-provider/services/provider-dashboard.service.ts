import { Injectable, inject } from '@angular/core';
import { ProviderApiService } from './provider-api.service';

import type {
  ProviderDashboardSummary
} from '../models/provider-dashboard.model';

@Injectable({ providedIn: 'root' })
export class ProviderDashboardService {

  private readonly api = inject(ProviderApiService);

  getOwnSummary() {
    return this.api.get<ProviderDashboardSummary>([
      'provider',
      'dashboard',
      'summary'
    ]);
  }
}
