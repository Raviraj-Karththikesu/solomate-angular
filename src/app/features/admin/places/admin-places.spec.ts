import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminPlaces } from './admin-places';
import {
  AdminPlacesService,
  type AdminPlace,
  type AdminPlaceWrite
} from './admin-places.service';

describe('Admin place management', () => {
  const kandy = '00000000-0000-4000-8000-0000000000a1';

  const lake: AdminPlace = {
    attractionId: '00000000-0000-4000-8000-0000000000b1',
    districtId: kandy,
    districtName: 'Kandy',
    name: 'Kandy Lake',
    description: 'A lake.',
    latitude: 7.2931,
    longitude: 80.6412,
    defaultVisitMinutes: 60,
    hoursSource: '06:00-18:00',
    isActive: true
  };

  const list = vi.fn();
  const districts = vi.fn();
  const interests = vi.fn();
  const nature = '00000000-0000-4000-8000-0000000000c1';
  const create = vi.fn();
  const update = vi.fn();
  const setStatus = vi.fn();

  function open() {
    const fixture = TestBed.createComponent(AdminPlaces);
    fixture.detectChanges();

    return fixture;
  }

  function choose(root: HTMLElement, id: string, label: string) {
    const select = root.querySelector<HTMLSelectElement>('#' + id)!;
    select.selectedIndex = Array.from(select.options).findIndex(
      option => option.textContent?.trim() === label
    );
    select.dispatchEvent(new Event('change'));
  }

  /** Opens the form and lets the template-driven controls register before typing. */
  async function openForm(fixture: ReturnType<typeof open>) {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('#place-add')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function fill(root: HTMLElement, id: string, value: string) {
    const control = root.querySelector<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('#' + id)!;
    control.value = value;
    control.dispatchEvent(new Event('input'));
    control.dispatchEvent(new Event('change'));
  }

  beforeEach(() => {
    list.mockReset().mockReturnValue(
      of({ items: [lake], totalCount: 1, page: 1, pageSize: 50 })
    );
    districts.mockReset().mockReturnValue(
      of([{ districtId: kandy, name: 'Kandy' }])
    );
    interests.mockReset().mockReturnValue(of([{ interestId: nature, name: 'Nature' }]));
    create.mockReset();
    update.mockReset();
    setStatus.mockReset();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AdminPlacesService,
          useValue: { list, districts, interests, create, update, setStatus }
        }
      ]
    });
  });

  it('lists the places with their district and status', () => {
    const fixture = open();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Kandy Lake');
    expect(text).toContain('Kandy · Active');
    expect(text).toContain('60 min');
  });

  it('shows interest tags and photo counts when the server sends them', () => {
    list.mockReturnValue(of({
      items: [{ ...lake, photoCount: 2, interests: [{ interestId: nature, name: 'Nature' }] }],
      totalCount: 1, page: 1, pageSize: 50
    }));
    const text = (open().nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('2 photos');
    expect(text).toContain('Nature');
  });

  it('sends the chosen interests with a new place', async () => {
    create.mockReturnValue(of({ ...lake, name: 'Royal Botanic Gardens' }));
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;
    await openForm(fixture);

    choose(el, 'place-district', 'Kandy');
    fill(el, 'place-name', 'Royal Botanic Gardens');
    fill(el, 'place-latitude', '7.2689');
    fill(el, 'place-longitude', '80.5963');
    const chip = Array.from(el.querySelectorAll<HTMLButtonElement>('.chip'))
      .find(b => b.textContent?.trim() === 'Nature')!;
    chip.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#place-save')!.click();
    fixture.detectChanges();

    const body = create.mock.calls[0][0] as AdminPlaceWrite;
    expect(body.interestIds).toEqual([nature]);
  });

  it('validates the form before sending anything', async () => {
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;

    await openForm(fixture);
    el.querySelector<HTMLButtonElement>('#place-save')!.click();
    fixture.detectChanges();

    expect(el.querySelector('#place-error')?.textContent).toContain(
      'Choose a district'
    );
    expect(create).not.toHaveBeenCalled();

    choose(el, 'place-district', 'Kandy');
    fill(el, 'place-name', 'Royal Botanic Gardens');
    fill(el, 'place-latitude', '123');
    fill(el, 'place-longitude', '80.6');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#place-save')!.click();
    fixture.detectChanges();

    expect(el.querySelector('#place-error')?.textContent).toContain(
      'Latitude must be'
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('adds a place, then reloads the list', async () => {
    create.mockReturnValue(of({ ...lake, name: 'Royal Botanic Gardens' }));
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;

    await openForm(fixture);
    choose(el, 'place-district', 'Kandy');
    fill(el, 'place-name', 'Royal Botanic Gardens');
    fill(el, 'place-latitude', '7.2689');
    fill(el, 'place-longitude', '80.5963');
    fill(el, 'place-minutes', '90');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#place-save')!.click();
    fixture.detectChanges();

    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0][0] as AdminPlaceWrite;
    expect(body).toMatchObject({
      districtId: kandy,
      name: 'Royal Botanic Gardens',
      latitude: 7.2689,
      longitude: 80.5963,
      defaultVisitMinutes: 90
    });
    expect(el.querySelector('#place-notice')?.textContent).toContain(
      'Added Royal Botanic Gardens'
    );
    expect(list).toHaveBeenCalledTimes(2);
    expect(el.querySelector('#place-name')).toBeNull();
  });

  it('keeps the typed values and offers a retry when the save is refused', async () => {
    create.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 }))
    );
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;

    await openForm(fixture);
    choose(el, 'place-district', 'Kandy');
    fill(el, 'place-name', 'Kandy Lake');
    fill(el, 'place-latitude', '7.29');
    fill(el, 'place-longitude', '80.64');
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('#place-save')!.click();
    fixture.detectChanges();

    expect(el.querySelector('#place-error')?.textContent).toContain(
      'already exists'
    );
    expect(el.querySelector<HTMLInputElement>('#place-name')!.value).toBe(
      'Kandy Lake'
    );
    expect(
      el.querySelector<HTMLButtonElement>('#place-save')!.textContent
    ).toContain('Retry save');
  });

  it('hides and re-activates a place', () => {
    setStatus.mockReturnValue(of({ ...lake, isActive: false }));
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;

    const hide = Array.from(el.querySelectorAll('button')).find(
      b => b.textContent?.trim() === 'Hide'
    )!;
    hide.click();
    fixture.detectChanges();

    expect(setStatus).toHaveBeenCalledWith(lake.attractionId, false);
    expect(el.querySelector('#place-notice')?.textContent).toContain(
      'hidden from travelers and providers'
    );
  });
});
