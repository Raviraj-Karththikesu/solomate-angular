export interface DashboardSummary {
  readonly totalUsers: number;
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

  return { totalUsers };
}