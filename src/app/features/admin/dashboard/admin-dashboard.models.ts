export interface DashboardSummary {
  readonly totalUsers: number;
  /** Work waiting for an admin; 0 when an older server does not send it. */
  readonly pendingProviders: number;
  readonly pendingListings: number;
  readonly openReports: number;
  readonly suspendedUsers: number;
  /** Further figures from newer servers; absent when the server does not send them all. */
  readonly details?: DashboardDetails;
}

export const DETAIL_KEYS = [
  'travelers',
  'serviceProviders',
  'activeHelpRequests',
  'helpRequestsWaitingTooLong',
  'activePlaces',
  'activePlacesWithoutPhotos',
  'activePlacesWithoutInterests',
  'tripsCreatedLast7Days',
] as const;

export type DashboardDetails = Readonly<Record<(typeof DETAIL_KEYS)[number], number>>;

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647;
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
  const summary = {
    totalUsers,
    pendingProviders: count(fields['pendingProviders']),
    pendingListings: count(fields['pendingListings']),
    openReports: count(fields['openReports']),
    suspendedUsers: count(fields['suspendedUsers']),
  };

  if (DETAIL_KEYS.every(key => isCount(fields[key]))) {
    const details = Object.fromEntries(DETAIL_KEYS.map(key => [key, fields[key] as number])) as DashboardDetails;

    return { ...summary, details };
  }

  return summary;
}