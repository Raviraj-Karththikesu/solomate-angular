export interface AdminCategory {
  readonly categoryId: string;
  readonly name: string;
  readonly slug: string;
  readonly isActive: boolean;
  readonly safetyRuleCode: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: string;
}

export interface AdminCategoryQuery {
  readonly search?: string;
  readonly isActive?: boolean;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminCategoryPage {
  readonly items: readonly AdminCategory[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export const DEFAULT_CATEGORY_QUERY: AdminCategoryQuery = {
  page: 1,
  pageSize: 20,
};

export function validCategoryId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';
}

export function validCategoryName(value: unknown): value is string {
  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= 100 &&
    !/[\u0000-\u001f\u007f-\u009f]/.test(value);
}

export function validCategorySlug(value: unknown): value is string {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 100 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !/[\r\n]/.test(value);
}

export function validCategoryVersion(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9+/]{11}=$/.test(value)
  ) return false;

  try {
    return atob(value).length === 8 &&
      btoa(atob(value)) === value;
  } catch {
    return false;
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid category response.');
  }
  return value as Record<string, unknown>;
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max;
}

function date(value: unknown): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new Error('Invalid category timestamp.');
  }
  return value;
}

export function validateCategoryQuery(query: AdminCategoryQuery): void {
  if (
    !integer(query.page, 1, 2147483647) ||
    !integer(query.pageSize, 1, 100) ||
    (query.page - 1) * query.pageSize > 2147483647 ||
    (query.search !== undefined &&
      (typeof query.search !== 'string' || query.search.length > 100)) ||
    (query.isActive !== undefined &&
      typeof query.isActive !== 'boolean')
  ) {
    throw new Error('Invalid category query.');
  }
}

export function parseCategory(value: unknown): AdminCategory {
  const r = record(value);
  const categoryId = r['categoryId'];
  const name = r['name'];
  const slug = r['slug'];
  const isActive = r['isActive'];
  const safetyRuleCode = r['safetyRuleCode'];
  const version = r['version'];

  if (
    !validCategoryId(categoryId) ||
    !validCategoryName(name) ||
    !validCategorySlug(slug) ||
    typeof isActive !== 'boolean' ||
    !validCategoryVersion(version) ||
    (safetyRuleCode !== null &&
      (typeof safetyRuleCode !== 'string' || safetyRuleCode.length > 50))
  ) {
    throw new Error('Invalid category response.');
  }

  const createdAt = date(r['createdAt']);
  const updatedAt = date(r['updatedAt']);

  if (Date.parse(updatedAt) < Date.parse(createdAt)) {
    throw new Error('Invalid category timestamp order.');
  }

  return {
    categoryId, name, slug, isActive,
    safetyRuleCode, createdAt, updatedAt, version,
  };
}

export function parseCategoryPage(value: unknown): AdminCategoryPage {
  const r = record(value);

  const items = r['items'];
  const page = r['page'];
  const pageSize = r['pageSize'];
  const totalCount = r['totalCount'];

  if (
    !Array.isArray(items) ||
    !integer(page, 1, 2147483647) ||
    !integer(pageSize, 1, 100) ||
    !integer(totalCount, 0, 2147483647) ||
    (page - 1) * pageSize > 2147483647 ||
    items.length > pageSize ||
    items.length > totalCount
  ) {
    throw new Error('Invalid category page.');
  }

  const parsed = items.map(parseCategory);

  if (new Set(parsed.map(x => x.categoryId.toLowerCase())).size !== parsed.length) {
    throw new Error('Duplicate categories.');
  }

  return { items: parsed, page, pageSize, totalCount };
}

export function createCategoryRequest(name: string, slug: string) {
  if (!validCategoryName(name) || !validCategorySlug(slug)) {
    throw new Error('Invalid category creation request.');
  }

  return { name: name.trim(), slug };
}

export function updateCategoryRequest(category: AdminCategory, name: string) {
  if (
    !validCategoryId(category.categoryId) ||
    !validCategoryVersion(category.version) ||
    !validCategoryName(name) ||
    category.name === name.trim()
  ) {
    throw new Error('Invalid category update request.');
  }

  return {
    name: name.trim(),
    expectedVersion: category.version,
  };
}

export function categoryStatusRequest(
  category: AdminCategory,
  isActive: boolean,
) {
  if (
    !validCategoryId(category.categoryId) ||
    !validCategoryVersion(category.version) ||
    typeof category.isActive !== 'boolean' ||
    typeof isActive !== 'boolean' ||
    category.isActive === isActive ||
    (isActive && category.safetyRuleCode !== null)
  ) {
    throw new Error('Invalid category status request.');
  }

  // Backend determines approved slugs and linked listing restrictions.
  return {
    isActive,
    expectedVersion: category.version,
  };
}