import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminProviderManage } from './admin-provider-manage';
import { AdminProvidersService } from './admin-providers.service';
import type { AdminProvider } from './admin-providers.models';

describe('Admin provider management', () => {
  const provider: AdminProvider = {
    providerId: '00000000-0000-4000-8000-000000000001', businessName: 'Test', status: 'Approved',
    updatedAt: '2026-11-24T08:00:00Z', version: 'AAAAAAAAAAE=',
  };
  let fixture: ComponentFixture<AdminProviderManage>;
  const setStatus = vi.fn();
  function root(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(root().querySelectorAll('button')).find(b => b.textContent?.trim() === label);
  }
  async function settle(): Promise<void> { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); }
  async function start(status: AdminProvider['status']): Promise<void> {
    fixture = TestBed.createComponent(AdminProviderManage);
    fixture.componentRef.setInput('provider', { ...provider, status });
    await settle();
    const d = root().querySelector('dialog');
    if (d) Object.defineProperties(d, {
      showModal: { value: () => { d.open = true; } }, close: { value: () => { d.open = false; } },
    });
  }
  beforeEach(() => {
    setStatus.mockReset();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AdminProvidersService, useValue: { setStatus } }] });
  });

  it.each(['Draft', 'PendingReview'] as const)('offers nothing for %s', async status => {
    await start(status);
    expect(root().querySelector('button')).toBeNull();
  });

  it.each([
    ['Approved', 'Suspend provider', 'Suspended'],
    ['Suspended', 'Reinstate provider', 'Approved'],
    ['Rejected', 'Let provider edit and resubmit', 'ChangesRequested'],
    ['ChangesRequested', 'Approve this provider', 'Approved'],
  ] as const)('moves a provider from %s with "%s"', async (from, label, target) => {
    setStatus.mockReturnValue(of({ ...provider, status: target }));
    await start(from);
    expect(button(label)!.disabled).toBe(true);
    const t = root().querySelector('textarea')!;
    t.value = 'Checked';
    t.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    button(label)!.click();
    await settle();
    expect(setStatus).not.toHaveBeenCalled();
    button('Confirm')!.click();
    await settle();
    expect(setStatus).toHaveBeenCalledExactlyOnceWith({ ...provider, status: from }, target, 'Checked');
  });
});
