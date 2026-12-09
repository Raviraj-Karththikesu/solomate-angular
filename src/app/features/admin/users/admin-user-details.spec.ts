import {
  TestBed,
  type ComponentFixture,
} from '@angular/core/testing';

import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import { BehaviorSubject, Subject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminUserDetails } from './admin-user-details';
import { AdminUsersService } from './admin-users.service';
import type { AdminUserDetail } from './admin-users.models';

describe('Admin user details and suspension', () => {
  const adminId = '00000000-0000-4000-8000-000000000001';
  const userId = '00000000-0000-4000-8000-000000000002';
  const otherId = '00000000-0000-4000-8000-000000000003';

  const user: AdminUserDetail = {
    userId,
    fullName: 'Test Traveler',
    role: 'Traveler',
    isActive: true,
    isEmailVerified: true,
    createdAt: '2026-11-24T08:00:00Z',
    updatedAt: null,
    version: 'AAAAAAAAAAE=',
  };

  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminUserDetails>;
  let details: Subject<AdminUserDetail>[];
  let mutations: Subject<AdminUserDetail>[];
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  const getUserById = vi.fn();
  const suspendTraveler = vi.fn();

  beforeEach(() => {
    session = signal<AuthState>({
      status: 'authenticated',
      user: {
        userId: adminId,
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    params = new BehaviorSubject(
      convertToParamMap({ userId }),
    );

    details = [];
    mutations = [];

    getUserById.mockReset();
    suspendTraveler.mockReset();

    getUserById.mockImplementation(() => {
      const response = new Subject<AdminUserDetail>();
      details.push(response);
      return response;
    });

    suspendTraveler.mockImplementation(() => {
      const response = new Subject<AdminUserDetail>();
      mutations.push(response);
      return response;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value },
            paramMap: params,
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentState: () => session(),
            state: session.asReadonly(),
          },
        },
        {
          provide: AdminUsersService,
          useValue: {
            getUserById,
            suspendTraveler,
          },
        },
      ],
    });
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function button(label: string): HTMLButtonElement {
    const result = Array.from(
      root().querySelectorAll('button'),
    ).find(b => b.textContent?.trim() === label);

    expect(result).toBeDefined();
    return result!;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminUserDetails);
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = root().querySelector('dialog')!;

    Object.defineProperties(dialog, {
      showModal: {
        value: vi.fn(() => { dialog.open = true; }),
      },
      close: {
        value: vi.fn(() => { dialog.open = false; }),
      },
    });

    fixture.detectChanges();
  }

  async function respond(
    value: AdminUserDetail = user,
  ): Promise<void> {
    const request = details[details.length - 1];

    request.next(value);
    request.complete();

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function enterReason(reason = 'Reviewed account'): Promise<void> {
    const textarea = root().querySelector('textarea')!;

    textarea.value = reason;
    textarea.dispatchEvent(
      new Event('input', { bubbles: true }),
    );

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function openConfirmation(): Promise<void> {
    await enterReason();

    button('Suspend account').click();
    fixture.detectChanges();

    expect(root().querySelector('dialog')?.open)
      .toBe(true);
  }

  async function confirm(): Promise<void> {
    await openConfirmation();

    button('Confirm suspension').click();
    fixture.detectChanges();
  }

  it('loads details from the route identifier', async () => {
    await start();

    expect(getUserById).toHaveBeenCalledWith(userId);
    expect(root().querySelector('sm-loading-indicator'))
      .not.toBeNull();
  });

  it('renders actual user details', async () => {
    await start();
    await respond();

    expect(root().textContent).toContain('Test Traveler');
    expect(root().textContent).toContain(userId);
    expect(root().textContent).toContain('Verified');
  });

  it('blocks anonymous detail requests', async () => {
    session.set({ status: 'anonymous' });

    await start();

    expect(getUserById).not.toHaveBeenCalled();
    expect(root().textContent).toContain('User details unavailable');
  });

  it('rejects invalid route identifiers', async () => {
    params.next(convertToParamMap({ userId: 'invalid' }));

    await start();

    expect(getUserById).not.toHaveBeenCalled();
  });

  it('requires a reason before confirmation', async () => {
    await start();
    await respond();

    expect(button('Suspend account').disabled).toBe(true);

    await enterReason('   ');

    expect(button('Suspend account').disabled).toBe(true);
    expect(suspendTraveler).not.toHaveBeenCalled();
  });

  it('offers reactivation instead of suspension for inactive users', async () => {
    await start();
    await respond({ ...user, isActive: false });

    expect(root().querySelector('textarea')).not.toBeNull();
    expect(root().textContent).toContain('Reactivate account');
    expect(root().textContent).not.toContain('Suspend account');
  });

  it.each(['SystemAdministrator', 'ServiceProvider'] as const)(
    'does not expose suspension for %s targets',
    async role => {
      await start();
      await respond({ ...user, role });

      expect(root().querySelector('textarea')).toBeNull();
      expect(suspendTraveler).not.toHaveBeenCalled();
    },
  );

  it('requires explicit confirmation before mutation', async () => {
    await start();
    await respond();
    await openConfirmation();

    expect(suspendTraveler).not.toHaveBeenCalled();
  });

  it('cancels without sending a mutation', async () => {
    await start();
    await respond();
    await openConfirmation();

    button('Cancel').click();
    fixture.detectChanges();

    expect(suspendTraveler).not.toHaveBeenCalled();
    expect(root().querySelector('dialog')?.open).toBe(false);
  });

  it('submits one mutation with the confirmed record and reason', async () => {
    await start();
    await respond();
    await confirm();

    button('Confirm suspension').click();

    expect(suspendTraveler).toHaveBeenCalledOnce();
    expect(suspendTraveler).toHaveBeenCalledWith(
      user,
      'Reviewed account',
    );
  });

  it('renders the confirmed updated account status', async () => {
    await start();
    await respond();
    await confirm();

    mutations[0].next({
      ...user,
      isActive: false,
      version: 'AAAAAAAAAAI=',
    });

    mutations[0].complete();
    fixture.detectChanges();

    expect(root().textContent)
      .toContain('Account suspended successfully.');

    expect(root().textContent).toContain('Inactive');
    // The suspended traveler can now be reactivated from the same page.
    expect(root().textContent).toContain('Reactivate account');
    expect(root().querySelector('dialog')?.open).toBe(false);
  });

  it.each([409, 503])(
    'requires fresh details after mutation failure %s',
    async status => {
      await start();
      await respond();
      await confirm();

      mutations[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(suspendTraveler).toHaveBeenCalledOnce();
      expect(root().querySelector('textarea')).toBeNull();

      expect(root().textContent)
        .toContain('Account status could not be confirmed');

      button('Reload account details').click();
      fixture.detectChanges();

      expect(getUserById).toHaveBeenCalledTimes(2);
      expect(suspendTraveler).toHaveBeenCalledOnce();
    },
  );

  it('clears private account information after logout', async () => {
    await start();
    await respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(root().textContent).not.toContain('Test Traveler');
    expect(root().querySelector('textarea')).toBeNull();
  });

  it('discards confirmation after a route change', async () => {
    await start();
    await respond();
    await openConfirmation();

    params.next(convertToParamMap({ userId: otherId }));
    fixture.detectChanges();

    expect(root().querySelector('dialog')?.open).toBe(false);
    expect(root().textContent).not.toContain('Test Traveler');
    expect(getUserById).toHaveBeenLastCalledWith(otherId);
    expect(suspendTraveler).not.toHaveBeenCalled();
  });

  it('cancels a pending mutation subscription after logout', async () => {
    await start();
    await respond();
    await confirm();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(mutations[0].observed).toBe(false);
    expect(root().querySelector('dialog')?.open).toBe(false);
    expect(root().textContent).not.toContain('Test Traveler');
  });

  it('cancels unfinished reads on destruction', async () => {
    await start();

    const request = details[0];

    fixture.destroy();

    expect(request.observed).toBe(false);
  });
});