export interface DashboardSummary {
  readonly totalUsers: number;
  readonly restrictedAccounts?: number;
  readonly openReports?: number;
}

function isValidCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 2147483647
  );
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function readOptionalCount(
  data: Record<string, unknown>,
  key: string,
): number | undefined {
  if (!Object.prototype.hasOwnProperty.call(data, key)) {
    return undefined;
  }

  const value = data[key];

  if (!isValidCount(value)) {
    throw new Error('Invalid dashboard statistics.');
  }

  return value;
}

export function parseDashboardSummary(
  response: unknown,
): DashboardSummary {
  if (!isRecord(response)) {
    throw new Error('Invalid dashboard response.');
  }

  if (response['success'] !== true) {
    throw new Error('Dashboard request was unsuccessful.');
  }

  const data = response['data'];

  if (!isRecord(data)) {
    throw new Error('Missing dashboard summary.');
  }

  const totalUsers = data['totalUsers'];

  if (!isValidCount(totalUsers)) {
    throw new Error('Invalid dashboard statistics.');
  }

  const restrictedAccounts =
    readOptionalCount(data, 'restrictedAccounts');

  const openReports =
    readOptionalCount(data, 'openReports');

  return {
    totalUsers,
    ...(restrictedAccounts !== undefined
      ? { restrictedAccounts }
      : {}),
    ...(openReports !== undefined
      ? { openReports }
      : {}),
  };
}
