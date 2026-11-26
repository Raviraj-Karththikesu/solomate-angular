import { Injectable, inject } from '@angular/core';
import { ProviderApiService } from './provider-api.service';

import type {
  ServiceCategory
} from '../models/service-category.model';

@Injectable({ providedIn: 'root' })
export class ProviderCategoryService {

  private readonly api = inject(ProviderApiService);

  getActiveCategories() {
    return this.api.get<readonly ServiceCategory[]>([
      'service-categories'
    ]);
  }
}
