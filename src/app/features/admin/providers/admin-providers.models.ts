export const PROVIDER_STATUSES = [
  'Draft', 'PendingReview', 'Approved', 'ChangesRequested', 'Rejected', 'Suspended',
] as const;
export type ProviderStatus = typeof PROVIDER_STATUSES[number];
export type ProviderDecision = 'Approved' | 'ChangesRequested' | 'Rejected';
/** Statuses an administrator can move a business to outside a review. */
export type ProviderManageStatus = 'Approved' | 'Suspended' | 'ChangesRequested';
export const PROVIDER_ACTIONS: Readonly<Record<string, readonly ProviderManageStatus[]>> = {
  Approved: ['Suspended'],
  Suspended: ['Approved', 'ChangesRequested'],
  Rejected: ['Approved', 'ChangesRequested'],
  ChangesRequested: ['Approved'],
};
export interface AdminProvider {
  readonly providerId: string;
  readonly businessName: string;
  readonly status: ProviderStatus;
  readonly updatedAt: string;
  readonly version: string;
  /** The account that owns this business (older servers do not send it). */
  readonly ownerUserId?: string;
  readonly ownerIsActive?: boolean;
}
export interface AdminProviderQuery {
  readonly search?: string;
  readonly status?: ProviderStatus;
  readonly sort: 'newest' | 'oldest';
  readonly page: number;
  readonly pageSize: number;
}
export interface AdminProviderPage {
  readonly items: readonly AdminProvider[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}
export interface ProviderReviewRequest {
  readonly decision: ProviderDecision;
  readonly reason: string;
  readonly expectedVersion: string;
}
export const DEFAULT_PROVIDER_QUERY: AdminProviderQuery = {
  sort: 'newest', page: 1, pageSize: 20,
};
function record(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function integer(v: unknown, min: number, max = 2147483647): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}
export function validProviderId(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
    && v !== '00000000-0000-0000-0000-000000000000';
}
export function validProviderVersion(v: unknown): v is string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(v)) return false;
  try { return atob(v).length === 8 && btoa(atob(v)) === v; } catch { return false; }
}
function status(v: unknown): v is ProviderStatus {
  return PROVIDER_STATUSES.some(s => s === v);
}
export function validateProviderQuery(q: AdminProviderQuery): void {
  if (!integer(q.page, 1) || !integer(q.pageSize, 1, 100) ||
      (q.page - 1) * q.pageSize > 2147483647 ||
      (q.sort !== 'newest' && q.sort !== 'oldest') ||
      (q.status !== undefined && !status(q.status)) ||
      (q.search !== undefined && (typeof q.search !== 'string' || q.search.length > 150))) {
    throw new Error('Invalid provider query.');
  }
}
export function parseProvider(v: unknown): AdminProvider {
  if (!record(v)) throw new Error('Invalid provider record.');
  const { providerId, businessName, status: state, updatedAt, version } = v;
  if (!validProviderId(providerId) || typeof businessName !== 'string' ||
      !status(state) || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt)) ||
      !validProviderVersion(version)) throw new Error('Invalid provider record.');
  const owner = validProviderId(v['ownerUserId'])
    ? { ownerUserId: v['ownerUserId'], ownerIsActive: v['ownerIsActive'] !== false } : {};
  return { providerId, businessName, status: state, updatedAt, version, ...owner };
}
export function parseProviderPage(v: unknown): AdminProviderPage {
  if (!record(v)) throw new Error('Invalid provider page.');
  const { items, totalCount, page, pageSize } = v;
  if (!Array.isArray(items) || !integer(totalCount, 0) || !integer(page, 1) ||
      !integer(pageSize, 1, 100) || items.length > pageSize || items.length > totalCount) {
    throw new Error('Invalid provider page.');
  }
  const parsed = items.map(parseProvider);
  if (new Set(parsed.map(p => p.providerId.toLowerCase())).size !== parsed.length) {
    throw new Error('Duplicate providers.');
  }
  return { items: parsed, totalCount, page, pageSize };
}
export function canReviewProvider(p: AdminProvider): boolean {
  return validProviderId(p.providerId) && p.status === 'PendingReview' && validProviderVersion(p.version);
}
export function createProviderReview(p: AdminProvider, decision: ProviderDecision, reason: string): ProviderReviewRequest {
  if (!canReviewProvider(p) || (decision !== 'Approved' && decision !== 'ChangesRequested' && decision !== 'Rejected') ||
      typeof reason !== 'string' || !reason.trim() || reason.length > 1000) {
    throw new Error('Invalid provider review.');
  }
  return { decision, reason: reason.trim(), expectedVersion: p.version };
}