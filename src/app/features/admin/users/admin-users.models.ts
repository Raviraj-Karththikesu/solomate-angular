export type AdminUserRole =
  | 'Traveler'
  | 'SystemAdministrator'
  | 'ServiceProvider';

export type UserSort = 'newest' | 'oldest';

export interface AdminUserSummary {
  readonly userId: string;
  readonly fullName: string;
  readonly role: AdminUserRole;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface AdminUserQuery {
  readonly search?: string;
  readonly role?: AdminUserRole;
  readonly isActive?: boolean;
  readonly sort: UserSort;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminUserPage {
  readonly items: readonly AdminUserSummary[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

const roles: readonly AdminUserRole[] = [
  'Traveler',
  'SystemAdministrator',
  'ServiceProvider',
];

export const DEFAULT_USER_QUERY: AdminUserQuery = {
  sort: 'newest',
  page: 1,
  pageSize: 20,
};

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value);
}

function isRole(value: unknown): value is AdminUserRole {
  return roles.some(role => role === value);
}

function isInteger(
  value: unknown,
  min: number,
  max = 2147483647,
): value is number {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max;
}

function isGuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';
}

export function validateUserQuery(
  query: AdminUserQuery,
): void {
  if (
    !isInteger(query.page, 1) ||
    !isInteger(query.pageSize, 1, 100) ||
    !['newest', 'oldest'].includes(query.sort) ||
    (query.role !== undefined && !isRole(query.role)) ||
    (query.isActive !== undefined &&
      typeof query.isActive !== 'boolean') ||
    (query.search !== undefined &&
      typeof query.search !== 'string')
  ) {
    throw new Error('Invalid user query.');
  }
}

export function parseUserSummary(
  value: unknown,
): AdminUserSummary {
  if (!isRecord(value)) {
    throw new Error('Invalid user record.');
  }

  const userId = value['userId'];
  const fullName = value['fullName'];
  const role = value['role'];
  const isActive = value['isActive'];
  const createdAt = value['createdAt'];

  if (
    !isGuid(userId) ||
    typeof fullName !== 'string' ||
    !isRole(role) ||
    typeof isActive !== 'boolean' ||
    typeof createdAt !== 'string' ||
    !Number.isFinite(Date.parse(createdAt))
  ) {
    throw new Error('Invalid user record.');
  }

  return {
    userId,
    fullName,
    role,
    isActive,
    createdAt,
  };
}

export function parseUserPage(
  response: unknown,
): AdminUserPage {
  if (
    !isRecord(response) ||
    response['success'] !== true ||
    !isRecord(response['data'])
  ) {
    throw new Error('Invalid user response.');
  }

  const data = response['data'];
  const items = data['items'];
  const totalCount = data['totalCount'];
  const page = data['page'];
  const pageSize = data['pageSize'];

  if (
    !Array.isArray(items) ||
    !isInteger(totalCount, 0) ||
    !isInteger(page, 1) ||
    !isInteger(pageSize, 1, 100) ||
    items.length > pageSize ||
    items.length > totalCount
  ) {
    throw new Error('Invalid user page.');
  }

  const parsedItems = items.map(parseUserSummary);

  if (
    new Set(parsedItems.map(user => user.userId.toLowerCase()))
      .size !== parsedItems.length
  ) {
    throw new Error('Duplicate user records.');
  }

  return {
    items: parsedItems,
    totalCount,
    page,
    pageSize,
  };
}

export interface AdminUserDetail extends AdminUserSummary {
  readonly isEmailVerified: boolean;
  readonly updatedAt: string | null;
  readonly version: string;
}

export interface SuspendTravelerRequest {
  readonly targetStatus: 'Restricted';
  readonly reason: string;
  readonly expectedVersion: string;
}

export function isValidUserId(value: unknown): value is string {
  return isGuid(value);
}

export function isValidUserVersion(
  value: unknown,
): value is string {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9+/]{11}=$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = atob(value);

    return decoded.length === 8 &&
      btoa(decoded) === value;
  } catch {
    return false;
  }
}

export function parseUserDetail(
  response: unknown,
): AdminUserDetail {
  if (
    !isRecord(response) ||
    response['success'] !== true ||
    !isRecord(response['data'])
  ) {
    throw new Error('Invalid user detail response.');
  }

  const data = response['data'];
  const summary = parseUserSummary(data);

  const isEmailVerified = data['isEmailVerified'];
  const updatedAt = data['updatedAt'];
  const version = data['version'];

  if (
    typeof isEmailVerified !== 'boolean' ||
    (
      updatedAt !== null &&
      (
        typeof updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(updatedAt))
      )
    ) ||
    !isValidUserVersion(version)
  ) {
    throw new Error('Invalid user detail.');
  }

  return {
    ...summary,
    isEmailVerified,
    updatedAt,
    version,
  };
}

export function canSuspendTraveler(
  user: AdminUserDetail,
  administratorId: string,
): boolean {
  return (
    isValidUserId(user.userId) &&
    isValidUserId(administratorId) &&
    user.userId.toLowerCase() !==
      administratorId.toLowerCase() &&
    user.role === 'Traveler' &&
    user.isActive === true &&
    isValidUserVersion(user.version)
  );
}

export function createSuspensionRequest(
  user: AdminUserDetail,
  administratorId: string,
  reason: string,
): SuspendTravelerRequest {
  if (
    !canSuspendTraveler(user, administratorId) ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 1000
  ) {
    throw new Error('Invalid suspension request.');
  }

  return {
    targetStatus: 'Restricted',
    reason: reason.trim(),
    expectedVersion: user.version,
  };
}