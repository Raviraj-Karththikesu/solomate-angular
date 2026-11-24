import { inject } from '@angular/core';
import { Router, type CanMatchFn } from '@angular/router';
import { isWebRole } from '../models/auth.models';
import { AuthService } from '../services/auth.service';

// Reserved for STEP 08. Until those root routes exist, denial returns to the welcome route.
export const AUTH_DESTINATIONS = { login: 'login', denied: 'access-denied' } as const;

function redirect(router: Router, path: string) {
  const available = router.config.some((route) => route.path === path);
  return router.createUrlTree(available ? ['/', path] : ['/']);
}

export const authGuard: CanMatchFn = () => {
  const session = inject(AuthService).currentState();
  return session.status === 'authenticated' || redirect(inject(Router), AUTH_DESTINATIONS.login);
};

// Route contract: data: { roles: [ROLES.administrator] }.
// Reject the entire declaration if any value is unsupported.
export const roleGuard: CanMatchFn = (route) => {
  const router = inject(Router);
  const session = inject(AuthService).currentState();
  if (session.status === 'anonymous') return redirect(router, AUTH_DESTINATIONS.login);
  const roles: unknown = route.data?.['roles'];
  return (
    (Array.isArray(roles) &&
      roles.length > 0 &&
      roles.every(isWebRole) &&
      roles.includes(session.user.role)) ||
    redirect(router, AUTH_DESTINATIONS.denied)
  );
};
