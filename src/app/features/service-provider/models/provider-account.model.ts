export interface ProviderAccountResponse {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly phoneNumber: string | null;
  readonly isEmailVerified: boolean;
}
