import { HttpErrorResponse } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AdminListingManage } from './admin-listing-manage';
import { AdminListingsService } from './admin-listings.service';
import type { AdminListing } from './admin-listings.models';

describe('Admin listing management', () => {
  const listing = {
    listingId: '00000000-0000-4000-8000-000000000001', title: 'Kottu', listingType: 'Food',
    description: 'Tasty', locationLabel: 'Kandy', status: 'Published', version: 'AAAAAAAAAAE=',
  } as unknown as AdminListing;
  let fixture: ComponentFixture<AdminListingManage>;
  const setStatus = vi.fn();
  const updateListing = vi.fn();
  const changed = vi.fn();

  function root(): HTMLElement { return fixture.nativeElement as HTMLElement; }
  function labels(): string[] { return Array.from(root().querySelectorAll('.actions button')).filter(b => !b.closest('dialog')).map(b => b.textContent!.trim()); }
  async function click(label: string): Promise<void> {
    const b = Array.from(root().querySelectorAll('button')).find(x => x.textContent?.trim() === label);
    expect(b).toBeDefined();
    b!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function type(selector: string, value: string): Promise<void> {
    const e = root().querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    e.value = value;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function start(value: AdminListing = listing): Promise<void> {
    fixture = TestBed.createComponent(AdminListingManage);
    fixture.componentRef.setInput('listing', value);
    fixture.componentInstance.changed.subscribe(changed);
    fixture.detectChanges();
    await fixture.whenStable();
    const d = root().querySelector('dialog')!;
    Object.defineProperties(d, {
      showModal: { value: () => { d.open = true; } }, close: { value: () => { d.open = false; } },
    });
    fixture.detectChanges();
  }

  beforeEach(() => {
    setStatus.mockReset(); updateListing.mockReset(); changed.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: AdminListingsService, useValue: { setStatus, updateListing } }],
    });
  });

  it.each([
    ['Published', ['Edit', 'Unpublish listing', 'Delete listing']],
    ['Unpublished', ['Edit', 'Publish listing', 'Delete listing']],
    ['PendingReview', ['Edit', 'Delete listing']],
    ['Archived', ['Restore listing']],
  ] as const)('offers the right actions for %s', async (status, expected) => {
    await start({ ...listing, status } as AdminListing);
    expect(labels()).toEqual(expected);
  });

  it('deletes only after a reason and a confirmation', async () => {
    setStatus.mockReturnValue(of(listing));
    await start();
    await click('Delete listing');
    expect(Array.from(root().querySelectorAll<HTMLButtonElement>('.actions button'))[0].disabled).toBe(true);
    await type('textarea', 'Fake listing');
    await click('Delete listing');
    expect(setStatus).not.toHaveBeenCalled();
    await click('Confirm');
    expect(setStatus).toHaveBeenCalledExactlyOnceWith(listing, 'Archived', 'Fake listing');
    expect(changed).toHaveBeenCalledWith('"Kottu": deleted.');
  });

  it('saves edits', async () => {
    updateListing.mockReturnValue(of({ ...listing, title: 'Cheese Kottu' }));
    await start();
    await click('Edit');
    await type('input[name=title]', 'Cheese Kottu');
    await click('Save changes');
    expect(updateListing.mock.calls[0][1]).toMatchObject({ title: 'Cheese Kottu', description: 'Tasty', locationLabel: 'Kandy' });
    expect(changed).toHaveBeenCalledWith('"Cheese Kottu": changes saved.');
  });

  it('explains a conflict and can be tried again', async () => {
    setStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    await start();
    await click('Unpublish listing');
    await type('textarea', 'Check');
    await click('Unpublish listing');
    await click('Confirm');
    expect(root().querySelector('[role=alert]')?.textContent).toContain('not possible right now');
    expect(changed).not.toHaveBeenCalled();
  });
});
