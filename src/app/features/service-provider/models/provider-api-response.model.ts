export interface ProviderApiResponse<T> {
  readonly success: boolean;
  readonly message?: string | null;
  readonly errors?: readonly string[] | null;
  readonly traceId?: string | null;
  readonly data?: T | null;
}
