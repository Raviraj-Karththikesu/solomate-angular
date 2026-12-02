import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { Button } from '../../../shared/directives/button';
import {
  AdminPlacesService,
  type AdminDistrict,
  type AdminPlace,
  type AdminPlaceWrite
} from './admin-places.service';

interface PlaceForm {
  id: string | null;
  districtId: string;
  name: string;
  description: string;
  latitude: string;
  longitude: string;
  visitMinutes: string;
  hours: string;
}

const EMPTY_FORM: PlaceForm = {
  id: null,
  districtId: '',
  name: '',
  description: '',
  latitude: '',
  longitude: '',
  visitMinutes: '',
  hours: ''
};

/**
 * Catalogue place management: list, search, add, edit and activate or
 * deactivate the places Trip Planning and Local Lens share. A place is never
 * deleted; deactivating hides it from travelers and providers while existing
 * links stay.
 */
@Component({
  selector: 'sm-admin-places',
  imports: [FormsModule, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-places.html',
  styleUrl: './admin-places.scss'
})
export class AdminPlaces implements OnInit {
  private readonly service = inject(AdminPlacesService);

  protected readonly places = signal<readonly AdminPlace[]>([]);
  protected readonly total = signal(0);
  protected readonly districts = signal<readonly AdminDistrict[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly form = signal<PlaceForm | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected search = '';
  protected statusFilter: '' | 'true' | 'false' = '';
  protected draft: PlaceForm = { ...EMPTY_FORM };

  ngOnInit(): void {
    this.service.districts().subscribe({
      next: items => this.districts.set(items),
      error: () => this.districts.set([])
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.service
      .list({
        search: this.search,
        isActive:
          this.statusFilter === '' ? undefined : this.statusFilter === 'true',
        page: 1,
        pageSize: 50
      })
      .subscribe({
        next: page => {
          this.places.set(page.items);
          this.total.set(page.totalCount);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('Places could not be loaded.');
        }
      });
  }

  protected resetFilters(): void {
    this.search = '';
    this.statusFilter = '';
    this.load();
  }

  protected startCreate(): void {
    this.draft = { ...EMPTY_FORM };
    this.formError.set(null);
    this.notice.set(null);
    this.form.set(this.draft);
  }

  protected startEdit(place: AdminPlace): void {
    this.draft = {
      id: place.attractionId,
      districtId: place.districtId,
      name: place.name,
      description: place.description ?? '',
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      visitMinutes:
        place.defaultVisitMinutes === null
          ? ''
          : String(place.defaultVisitMinutes),
      hours: place.hoursSource ?? ''
    };
    this.formError.set(null);
    this.notice.set(null);
    this.form.set(this.draft);
  }

  protected cancelForm(): void {
    this.form.set(null);
    this.formError.set(null);
  }

  /** Checks the form before it is sent; the server checks everything again. */
  private build(): AdminPlaceWrite | null {
    const d = this.draft;
    const latitude = Number(d.latitude);
    const longitude = Number(d.longitude);
    const minutes = d.visitMinutes.trim() === '' ? null : Number(d.visitMinutes);

    if (!d.districtId) {
      this.formError.set('Choose a district.');
    } else if (d.name.trim().length < 2) {
      this.formError.set('Enter the place name (at least 2 characters).');
    } else if (
      d.latitude.trim() === '' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      this.formError.set('Latitude must be a number between -90 and 90.');
    } else if (
      d.longitude.trim() === '' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      this.formError.set('Longitude must be a number between -180 and 180.');
    } else if (
      minutes !== null &&
      (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    ) {
      this.formError.set('Visit minutes must be a whole number from 1 to 1440.');
    } else {
      this.formError.set(null);

      return {
        districtId: d.districtId,
        name: d.name.trim(),
        description: d.description.trim() || null,
        latitude,
        longitude,
        defaultVisitMinutes: minutes,
        hoursSource: d.hours.trim() || null
      };
    }

    return null;
  }

  protected save(): void {
    const body = this.build();
    if (!body || this.saving()) {
      return;
    }

    this.saving.set(true);
    const id = this.draft.id;
    const request = id
      ? this.service.update(id, body)
      : this.service.create(body);

    request.subscribe({
      next: place => {
        // Success closes the form; a failure below keeps every typed value so
        // the save can be retried without retyping or creating a duplicate.
        this.saving.set(false);
        this.form.set(null);
        this.notice.set(
          id ? `Saved changes to ${place.name}.` : `Added ${place.name}.`
        );
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.explain(error));
      }
    });
  }

  protected toggle(place: AdminPlace): void {
    this.notice.set(null);
    this.service.setStatus(place.attractionId, !place.isActive).subscribe({
      next: updated => {
        this.notice.set(
          updated.isActive
            ? `${updated.name} is active again.`
            : `${updated.name} is hidden from travelers and providers.`
        );
        this.load();
      },
      error: () => this.notice.set('The status could not be changed.')
    });
  }

  private explain(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 409) {
        return 'A place with this name already exists in that district.';
      }
      if (error.status === 400) {
        return 'The server did not accept these values. Check the district, name and coordinates.';
      }
      if (error.status === 403 || error.status === 401) {
        return 'Your session cannot manage places. Sign in as an administrator.';
      }
    }

    return 'The place was not saved. Try again.';
  }
}
