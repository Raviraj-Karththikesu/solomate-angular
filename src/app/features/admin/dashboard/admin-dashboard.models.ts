export interface DashboardSummary {
  readonly totalUsers: number;
  /** Work waiting for an admin; 0 when an older server does not send it. */
  readonly pendingProviders: number;
  readonly pendingListings: number;
  readonly openReports: number;
  readonly suspendedUsers: number;
}

function count(value: unknown): number {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 2147483647
    ? value
    : 0;
}

export function parseDashboardSummary(
  response: unknown,
): DashboardSummary {
  if (!response || typeof response !== 'object') {
    throw new Error('Invalid dashboard response.');
  }

  const envelope = response as Record<string, unknown>;

  if (envelope['success'] !== true) {
    throw new Error('Dashboard request was unsuccessful.');
  }

  const data = envelope['data'];

  if (!data || typeof data !== 'object') {
    throw new Error('Missing dashboard summary.');
  }

  const totalUsers =
    (data as Record<string, unknown>)['totalUsers'];

  if (
    typeof totalUsers !== 'number' ||
    !Number.isSafeInteger(totalUsers) ||
    totalUsers < 0 ||
    totalUsers > 2147483647
  ) {
    throw new Error('Invalid dashboard statistics.');
  }

  const fields = data as Record<string, unknown>;

  return {
    totalUsers,
    pendingProviders: count(fields['pendingProviders']),
    pendingListings: count(fields['pendingListings']),
    openReports: count(fields['openReports']),
    suspendedUsers: count(fields['suspendedUsers']),
  };
}