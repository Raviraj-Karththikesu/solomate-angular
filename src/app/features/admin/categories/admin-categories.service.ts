import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map } from 'rxjs';

import {
  API_CONFIG, buildApiUrl,
} from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

import {
  type AdminCategory,
  type AdminCategoryQuery,
  validCategoryId,
  validateCategoryQuery,
  parseCategory,
  parseCategoryPage,
  createCategoryRequest,
  updateCategoryRequest,
  categoryStatusRequest,
} from './admin-categories.models';

@Injectable({ providedIn: 'root' })
export class AdminCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdmin(): void {
    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      throw new Error('Administrator session required.');
    }
  }

  private url(...segments: string[]) {
    return buildApiUrl(
      this.config, 'v1', 'admin', 'service-categories', ...segments,
    );
  }

  getCategories(query: AdminCategoryQuery) {
    return defer(() => {
      this.requireAdmin();
      validateCategoryQuery(query);

      let params = new HttpParams()
        .set('page', query.page)
        .set('pageSize', query.pageSize);

      if (query.search?.trim()) {
        params = params.set('search', query.search.trim());
      }

      if (query.isActive !== undefined) {
        params = params.set('isActive', query.isActive);
      }

      return this.http.get<unknown>(this.url(), { params }).pipe(
        map(parseCategoryPage),
        map(result => {
          if (
            result.page !== query.page ||
            result.pageSize !== query.pageSize ||
            (query.isActive !== undefined &&
              result.items.some(x => x.isActive !== query.isActive))
          ) {
            throw new Error('Unexpected category page.');
          }
          return result;
        }),
      );
    });
  }

  getCategoryById(id: string) {
    return defer(() => {
      this.requireAdmin();

      if (!validCategoryId(id)) {
        throw new Error('Invalid category identifier.');
      }

      return this.http.get<unknown>(this.url(id)).pipe(
        map(parseCategory),
        map(result => {
          if (result.categoryId.toLowerCase() !== id.toLowerCase()) {
            throw new Error('Unexpected category.');
          }
          return result;
        }),
      );
    });
  }

  createCategory(name: string, slug: string) {
    return defer(() => {
      this.requireAdmin();
      const body = createCategoryRequest(name, slug);

      return this.http.post<unknown>(this.url(), body).pipe(
        map(parseCategory),
        map(result => {
          if (
            result.name !== body.name ||
            result.slug !== body.slug ||
            result.isActive ||
            result.safetyRuleCode !== null
          ) {
            throw new Error('Unexpected category creation result.');
          }
          return result;
        }),
      );
    });
  }

  updateCategory(category: AdminCategory, name: string) {
    return defer(() => {
      this.requireAdmin();
      const body = updateCategoryRequest(category, name);

      return this.http.patch<unknown>(
        this.url(category.categoryId), body,
      ).pipe(
        map(parseCategory),
        map(result => {
          this.validateMutation(category, result);

          if (
            result.name !== body.name ||
            result.isActive !== category.isActive
          ) {
            throw new Error('Unexpected category update result.');
          }
          return result;
        }),
      );
    });
  }

  setCategoryStatus(category: AdminCategory, isActive: boolean) {
    return defer(() => {
      this.requireAdmin();
      const body = categoryStatusRequest(category, isActive);

      return this.http.patch<unknown>(
        this.url(category.categoryId, 'status'), body,
      ).pipe(
        map(parseCategory),
        map(result => {
          this.validateMutation(category, result);

          if (
            result.isActive !== isActive ||
            result.name !== category.name
          ) {
            throw new Error('Unexpected category status result.');
          }
          return result;
        }),
      );
    });
  }

  private validateMutation(before: AdminCategory, after: AdminCategory): void {
    if (
      after.categoryId.toLowerCase() !== before.categoryId.toLowerCase() ||
      after.version === before.version ||
      after.slug !== before.slug ||
      after.safetyRuleCode !== before.safetyRuleCode ||
      after.createdAt !== before.createdAt
    ) {
      throw new Error('Unexpected category mutation result.');
    }
  }
}