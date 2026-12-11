export const LISTING_STATUSES = [
  'Draft', 'PendingReview', 'Published', 'ChangesRequested', 'Rejected', 'Unpublished', 'Archived',
] as const;
export type AdminListingStatus = typeof LISTING_STATUSES[number];
export type ListingDecision = 'Approved' | 'ChangesRequested' | 'Rejected';

/** Statuses an administrator can move a listing to outside a review (Archived = deleted). */
export type ListingManageStatus = 'Published' | 'Unpublished' | 'Archived';
export const LISTING_ACTIONS: Readonly<Record<string, readonly ListingManageStatus[]>> = {
  Draft: ['Archived'],
  PendingReview: ['Archived'],
  Published: ['Unpublished', 'Archived'],
  ChangesRequested: ['Published', 'Archived'],
  Rejected: ['Published', 'Archived'],
  Unpublished: ['Published', 'Archived'],
  Archived: ['Unpublished'],
};

export interface ListingEdit {
  readonly title: string;
  readonly listingType: string;
  readonly description: string;
  readonly locationLabel: string;
  readonly priceMin: number | null;
  readonly priceMax: number | null;
  readonly currencyCode: string;
}

export interface AdminListing {
  readonly listingId: string;
  readonly title: string;
  readonly businessName: string;
  readonly categoryName: string;
  readonly status: string;
  readonly updatedAt: string;
  readonly version: string;
  // Details for the reviewer (null when the provider left them empty).
  readonly listingType?: string | null;
  readonly description?: string | null;
  readonly locationLabel?: string | null;
  readonly attractionName?: string | null;
  readonly priceMin?: number | null;
  readonly priceMax?: number | null;
  readonly currencyCode?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly imageMediaId?: string | null;
}

export interface AdminListingPage {
  readonly items: readonly AdminListing[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminListingQuery {
  readonly status?: AdminListingStatus;
  readonly search?: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface ListingReviewRequest {
  readonly decision: ListingDecision;
  readonly reason: string;
  readonly expectedVersion: string;
}

export const DEFAULT_LISTING_QUERY: AdminListingQuery = {
  status: 'PendingReview', page: 1, pageSize: 20,
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function integer(v: unknown, min: number, max = 2147483647): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}

export function validListingId(v: unknown): v is string {
  return typeof v === 'string' && GUID.test(v) && v !== '00000000-0000-0000-0000-000000000000';
}

export function validListingVersion(v: unknown): v is string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(v)) return false;
  try { return atob(v).length === 8 && btoa(atob(v)) === v; } catch { return false; }
}

export function validateListingQuery(q: AdminListingQuery): void {
  if (!integer(q.page, 1) || !integer(q.pageSize, 1, 100) ||
      (q.page - 1) * q.pageSize > 2147483647 ||
      (q.status !== undefined && !LISTING_STATUSES.some(s => s === q.status))) {
    throw new Error('Invalid listing query.');
  }
}

export function parseListing(v: unknown): AdminListing {
  if (!record(v)) throw new Error('Invalid listing record.');
  const { listingId, title, businessName, categoryName, status, updatedAt, version } = v;
  if (!validListingId(listingId) || typeof title !== 'string' || typeof businessName !== 'string' ||
      typeof categoryName !== 'string' || typeof status !== 'string' ||
      typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt)) ||
      !validListingVersion(version)) throw new Error('Invalid listing record.');
  return {
    listingId, title, businessName, categoryName, status, updatedAt, version,
    listingType: text(v['listingType']),
    description: text(v['description']),
    locationLabel: text(v['locationLabel']),
    attractionName: text(v['attractionName']),
    priceMin: amount(v['priceMin']),
    priceMax: amount(v['priceMax']),
    currencyCode: text(v['currencyCode']),
    latitude: coordinate(v['latitude'], 90),
    longitude: coordinate(v['longitude'], 180),
    imageMediaId: validListingId(v['imageMediaId']) ? v['imageMediaId'] : undefined,
  };
}

/** Optional detail fields: anything unexpected is dropped rather than shown. */
function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v : undefined;
}

function amount(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

function coordinate(v: unknown, limit: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit ? v : undefined;
}

export function parseListingPage(v: unknown): AdminListingPage {
  if (!record(v)) throw new Error('Invalid listing page.');
  const { items, totalCount, page, pageSize } = v;
  if (!Array.isArray(items) || !integer(totalCount, 0) || !integer(page, 1) ||
      !integer(pageSize, 1, 100) || items.length > pageSize || items.length > totalCount) {
    throw new Error('Invalid listing page.');
  }
  const parsed = items.map(parseListing);
  if (new Set(parsed.map(l => l.listingId.toLowerCase())).size !== parsed.length) {
    throw new Error('Duplicate listings.');
  }
  return { items: parsed, totalCount, page, pageSize };
}

export function canReviewListing(l: AdminListing): boolean {
  return validListingId(l.listingId) && l.status === 'PendingReview' && validListingVersion(l.version);
}

export function createListingReview(l: AdminListing, decision: ListingDecision, reason: string): ListingReviewRequest {
  if (!canReviewListing(l) ||
      (decision !== 'Approved' && decision !== 'ChangesRequested' && decision !== 'Rejected') ||
      typeof reason !== 'string' || !reason.trim() || reason.length > 1000) {
    throw new Error('Invalid listing review.');
  }
  return { decision, reason: reason.trim(), expectedVersion: l.version };
}

/** What the listing's status becomes after a decision. */
export function statusAfter(decision: ListingDecision): string {
  return decision === 'Approved' ? 'Published' : decision;
}
