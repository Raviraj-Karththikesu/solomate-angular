import { Injectable, inject } from '@angular/core';
import { ProviderApiService } from './provider-api.service';

import type {
  ProviderAccountResponse
} from '../models/provider-account.model';

@Injectable({ providedIn: 'root' })
export class ProviderAccountService {

  private readonly api = inject(ProviderApiService);

  getOwnAccount() {
    return this.api.get<ProviderAccountResponse>([
      'provider',
      'account'
    ]);
  }
}
