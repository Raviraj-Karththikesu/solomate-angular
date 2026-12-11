export const AUDIT_ACTIONS = [
  'ReportReviewStarted',
  'ReportResolved',
  'ReportDismissed',
  'ProviderApproved',
  'ProviderRejected',
  'ProviderChangesRequested',
  'ProviderSuspended',
  'ProviderReinstated',
  'ProviderReopened',
  'ListingApproved',
  'ListingRejected',
  'ListingChangesRequested',
  'ListingEdited',
  'ListingUnpublished',
  'ListingRepublished',
  'ListingDeleted',
  'ATTRACTION_CREATE',
  'ATTRACTION_UPDATE',
  'ATTRACTION_ACTIVATE',
  'ATTRACTION_DEACTIVATE',
  'ServiceCategoryCreated',
  'ServiceCategoryUpdated',
  'ServiceCategoryActivated',
  'ServiceCategoryDeactivated',
  'UserSuspended',
  'UserReactivated',
  'AnnouncementSent',
] as const;

export const AUDIT_TARGETS = [
  'Report',
  'ProviderProfile',
  'ProviderListing',
  'ServiceCategory',
  'Attraction',
  'User',
  'Announcement',
] as const;

export const AUDIT_SORT_FIELDS = [
  'CreatedAt',
  'Action',
  'TargetType',
] as const;

export type AuditAction = typeof AUDIT_ACTIONS[number];
export type AuditTarget = typeof AUDIT_TARGETS[number];
export type AuditSortField = typeof AUDIT_SORT_FIELDS[number];
export type AuditSortDirection = 'asc' | 'desc';

export interface AdminAuditEvent {
  readonly auditId: string;
  readonly actorUserId: string;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly createdAt: string;
}

export interface AdminAuditQuery {
  readonly actorUserId?: string;
  readonly action?: AuditAction;
  readonly targetType?: AuditTarget;
  readonly targetId?: string;
  readonly fromUtc?: string;
  readonly toUtc?: string;
  readonly page: number;
  readonly pageSize: number;
  readonly sortBy: AuditSortField;
  readonly sortDirection: AuditSortDirection;
}

export interface AdminAuditPage {
  readonly items: readonly AdminAuditEvent[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export const DEFAULT_AUDIT_QUERY: AdminAuditQuery = {
  page: 1,
  pageSize: 20,
  sortBy: 'CreatedAt',
  sortDirection: 'desc',
};

export function validAuditId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000' &&
    value.length === 36;
}

export function validAuditUtc(value: unknown): value is string {
  if (typeof value !== 'string') return false;

  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(?:Z|\+00:00)$/.exec(value);

  if (!match || match[0] !== value) return false;

  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return false;

  return parsed.getUTCFullYear() === Number(match[1]) &&
    Number(match[1]) >= 1 &&
    parsed.getUTCMonth() + 1 === Number(match[2]) &&
    parsed.getUTCDate() === Number(match[3]) &&
    parsed.getUTCHours() === Number(match[4]) &&
    parsed.getUTCMinutes() === Number(match[5]) &&
    parsed.getUTCSeconds() === Number(match[6]);
}

function utcOrderKey(value: string): string {
  const text = value.replace(/\+00:00$/, 'Z');
  const parts = text.slice(0, -1).split('.');
  return parts[0] + '.' + (parts[1] ?? '').padEnd(7, '0');
}

function integer(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid audit response.');
  }

  return value as Record<string, unknown>;
}

function validText(value: unknown, max: number): value is string {
  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= max &&
    !/[\u0000-\u001f\u007f-\u009f]/.test(value);
}

export function validateAuditQuery(query: AdminAuditQuery): void {
  if (
    !integer(query.page, 1, 2147483647) ||
    !integer(query.pageSize, 1, 100) ||
    (query.page - 1) * query.pageSize > 2147483647 ||
    !AUDIT_SORT_FIELDS.includes(query.sortBy) ||
    !['asc', 'desc'].includes(query.sortDirection) ||
    (query.actorUserId !== undefined &&
      !validAuditId(query.actorUserId)) ||
    (query.targetId !== undefined &&
      !validAuditId(query.targetId)) ||
    (query.action !== undefined &&
      !AUDIT_ACTIONS.includes(query.action)) ||
    (query.targetType !== undefined &&
      !AUDIT_TARGETS.includes(query.targetType)) ||
    (query.fromUtc !== undefined &&
      !validAuditUtc(query.fromUtc)) ||
    (query.toUtc !== undefined &&
      !validAuditUtc(query.toUtc))
  ) {
    throw new Error('Invalid audit query.');
  }

  if (
    query.fromUtc !== undefined &&
    query.toUtc !== undefined &&
    utcOrderKey(query.fromUtc) > utcOrderKey(query.toUtc)
  ) {
    throw new Error('Invalid audit date range.');
  }
}

export function parseAuditEvent(value: unknown): AdminAuditEvent {
  const r = record(value);

  const auditId = r['auditId'];
  const actorUserId = r['actorUserId'];
  const action = r['action'];
  const targetType = r['targetType'];
  const targetId = r['targetId'];
  const createdAt = r['createdAt'];

  if (
    !validAuditId(auditId) ||
    !validAuditId(actorUserId) ||
    !validText(action, 80) ||
    !validText(targetType, 40) ||
    (targetId !== null && !validAuditId(targetId)) ||
    !validAuditUtc(createdAt)
  ) {
    throw new Error('Invalid audit event.');
  }

  return {
    auditId,
    actorUserId,
    action,
    targetType,
    targetId,
    createdAt,
  };
}

export function parseAuditPage(value: unknown): AdminAuditPage {
  const r = record(value);

  const items = r['items'];
  const totalCount = r['totalCount'];
  const page = r['page'];
  const pageSize = r['pageSize'];

  if (
    !Array.isArray(items) ||
    !integer(totalCount, 0, 2147483647) ||
    !integer(page, 1, 2147483647) ||
    !integer(pageSize, 1, 100) ||
    (page - 1) * pageSize > 2147483647 ||
    items.length > pageSize ||
    items.length > totalCount
  ) {
    throw new Error('Invalid audit page.');
  }

  const parsed = items.map(parseAuditEvent);

  if (
    new Set(parsed.map(x => x.auditId.toLowerCase())).size
      !== parsed.length
  ) {
    throw new Error('Duplicate audit events.');
  }

  return {
    items: parsed,
    totalCount,
    page,
    pageSize,
  };
}