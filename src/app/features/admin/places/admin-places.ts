import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { Button } from '../../../shared/directives/button';
import { MapPicker, type MapPoint } from '../../../shared/components/map-picker/map-picker';
import {
  AdminPlacesService,
  type AdminDistrict,
  type AdminInterest,
  type AdminPlace,
  type AdminPlaceWrite,
  type PlacePhoto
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
  interestIds: string[];
}

interface PendingPhoto {
  readonly file: File;
  readonly url: string;
}

const EMPTY_FORM: PlaceForm = {
  id: null,
  districtId: '',
  name: '',
  description: '',
  latitude: '',
  longitude: '',
  visitMinutes: '',
  hours: '',
  interestIds: []
};

/**
 * Catalogue place management: list, search, add, edit and activate or
 * deactivate the places Trip Planning and Local Lens share. A place is never
 * deleted; deactivating hides it from travelers and providers while existing
 * links stay.
 */
@Component({
  selector: 'sm-admin-places',
  imports: [FormsModule, Button, MapPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-places.html',
  styleUrl: './admin-places.scss'
})
export class AdminPlaces implements OnInit {
  private readonly service = inject(AdminPlacesService);

  protected readonly places = signal<readonly AdminPlace[]>([]);
  protected readonly total = signal(0);
  protected readonly districts = signal<readonly AdminDistrict[]>([]);
  protected readonly interests = signal<readonly AdminInterest[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly form = signal<PlaceForm | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected search = '';
  protected statusFilter: '' | 'true' | 'false' = '';
  protected interestFilter = '';
  protected missingFilter: '' | 'interests' | 'photos' = '';
  protected draft: PlaceForm = { ...EMPTY_FORM };

  /** Photos of the place being edited (already on the server). */
  protected readonly photos = signal<readonly PlacePhoto[]>([]);
  /** Photos chosen while adding a place; uploaded right after it is created. */
  protected readonly pendingPhotos = signal<readonly PendingPhoto[]>([]);
  protected readonly photoBusy = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly maxPhotos = 10;

  /** The pin shown on the map, from the latitude and longitude fields. */
  protected pinPoint(): MapPoint | null {
    const latitude = Number(this.draft.latitude);
    const longitude = Number(this.draft.longitude);

    return this.draft.latitude.trim() !== '' &&
      this.draft.longitude.trim() !== '' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180
      ? { latitude, longitude }
      : null;
  }

  protected hasInterest(id: string): boolean {
    return this.draft.interestIds.includes(id);
  }

  protected toggleInterest(id: string): void {
    const ids = this.draft.interestIds;
    this.draft = {
      ...this.draft,
      interestIds: ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
    };
    this.form.set(this.draft);
  }

  protected tagNames(place: AdminPlace): string {
    return (place.interests ?? []).map(i => i.name).join(', ');
  }

  protected setPin(point: MapPoint): void {
    this.draft = {
      ...this.draft,
      latitude: String(point.latitude),
      longitude: String(point.longitude)
    };
    this.form.set(this.draft);
  }

  protected photoSrc(photo: PlacePhoto): string {
    return this.service.photoSrc(this.draft.id ?? '', photo.mediaId);
  }

  private static readonly photoTypes = ['image/jpeg', 'image/png', 'image/webp'];

  /** Checks a chosen file the same way the server will. */
  private checkPhoto(file: File): string | null {
    if (!AdminPlaces.photoTypes.includes(file.type)) {
      return `${file.name}: use a JPEG, PNG or WebP photo.`;
    }
    if (file.size > 5 * 1024 * 1024) {
      return `${file.name}: the photo must be 5 MB or smaller.`;
    }

    return null;
  }

  protected choosePhotos(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const files = Array.from(inputElement.files ?? []);
    inputElement.value = '';
    this.photoError.set(null);

    const problem = files.map(f => this.checkPhoto(f)).find(p => p !== null);
    if (problem) {
      this.photoError.set(problem);
      return;
    }

    const id = this.draft.id;
    const room = this.maxPhotos - (id ? this.photos().length : this.pendingPhotos().length);
    if (files.length > room) {
      this.photoError.set(`A place can have up to ${this.maxPhotos} photos.`);
      return;
    }

    if (!id) {
      this.pendingPhotos.set([
        ...this.pendingPhotos(),
        ...files.map(file => ({ file, url: URL.createObjectURL(file) }))
      ]);
      return;
    }

    this.uploadAll(id, files, () => this.loadPhotos(id));
  }

  protected removePending(photo: PendingPhoto): void {
    URL.revokeObjectURL(photo.url);
    this.pendingPhotos.set(this.pendingPhotos().filter(p => p !== photo));
  }

  private clearPhotos(): void {
    for (const p of this.pendingPhotos()) URL.revokeObjectURL(p.url);
    this.pendingPhotos.set([]);
    this.photos.set([]);
    this.photoError.set(null);
  }

  protected removePhoto(photo: PlacePhoto): void {
    const id = this.draft.id;
    if (!id || this.photoBusy()) return;

    this.photoBusy.set(true);
    this.photoError.set(null);
    this.service.removePhoto(id, photo.mediaId).subscribe({
      next: () => {
        this.photoBusy.set(false);
        this.loadPhotos(id);
      },
      error: () => {
        this.photoBusy.set(false);
        this.photoError.set('The photo could not be removed. Try again.');
      }
    });
  }

  private loadPhotos(id: string): void {
    this.service.photos(id).subscribe({
      next: items => this.photos.set(items),
      error: () => this.photos.set([])
    });
  }

  /** Uploads one file after another so their order is kept. */
  private uploadAll(id: string, files: readonly File[], done: () => void): void {
    if (files.length === 0) {
      this.photoBusy.set(false);
      done();
      return;
    }

    this.photoBusy.set(true);
    const [first, ...rest] = files;
    this.service.addPhoto(id, first).subscribe({
      next: () => this.uploadAll(id, rest, done),
      error: (error: unknown) => {
        this.photoBusy.set(false);
        this.photoError.set(this.explainPhoto(error, first.name));
        done();
      }
    });
  }

  private explainPhoto(error: unknown, name: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 415) return `${name}: use a JPEG, PNG or WebP photo.`;
      if (error.status === 413) return `${name}: the photo must be 5 MB or smaller.`;
      if (error.status === 409) return `A place can have up to ${this.maxPhotos} photos.`;
      if (error.status === 503) return 'Photo storage is not set up on the server.';
    }

    return `${name} was not uploaded. Try again.`;
  }

  ngOnInit(): void {
    this.service.districts().subscribe({
      next: items => this.districts.set(items),
      error: () => this.districts.set([])
    });
    this.service.interests().subscribe({
      next: items => this.interests.set(items),
      error: () => this.interests.set([])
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
        interestId: this.interestFilter || undefined,
        missing: this.missingFilter || undefined,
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
    this.interestFilter = '';
    this.missingFilter = '';
    this.load();
  }

  protected startCreate(): void {
    this.draft = { ...EMPTY_FORM };
    this.clearPhotos();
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
      hours: place.hoursSource ?? '',
      interestIds: (place.interests ?? []).map(i => i.interestId)
    };
    this.formError.set(null);
    this.notice.set(null);
    this.clearPhotos();
    this.loadPhotos(place.attractionId);
    this.form.set(this.draft);
  }

  protected cancelForm(): void {
    this.form.set(null);
    this.formError.set(null);
    this.clearPhotos();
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
        hoursSource: d.hours.trim() || null,
        interestIds: [...d.interestIds]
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
        const pending = this.pendingPhotos().map(p => p.file);
        const finish = () => {
          const failed = this.photoError();
          this.form.set(null);
          this.clearPhotos();
          this.notice.set(
            (id ? `Saved changes to ${place.name}.` : `Added ${place.name}.`) +
              (failed ? ` ${failed} Open Edit to add photos again.` : '')
          );
          this.load();
        };

        if (!id && pending.length > 0) {
          // The place exists now, so its photos can be stored.
          this.uploadAll(place.attractionId, pending, finish);
        } else {
          finish();
        }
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
