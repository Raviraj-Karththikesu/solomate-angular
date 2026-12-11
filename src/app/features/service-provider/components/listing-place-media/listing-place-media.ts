import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ProviderListingService } from '../../services/provider-listing.service';
import { ProviderPlaceMediaService } from '../../services/provider-place-media.service';
import type { ProviderListing } from '../../models/provider-listing.model';
import {
  MapPicker,
  type MapPoint
} from '../../../../shared/components/map-picker/map-picker';
import type {
  ProviderListingMedia,
  ProviderPlace
} from '../../models/provider-place.model';

/** What this section needs to know about the listing it edits. */
export interface PlaceMediaListing {
  readonly listingId: string;
  readonly version: string;
  readonly attractionId?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

/**
 * "Place and image" for one draft Local Lens listing: choose the catalogue place
 * the content belongs to, and add or remove its image. After every change the
 * listing is read again and handed to the page, so the page always holds the
 * newest version (needed for the next save or "Submit for review").
 */
@Component({
  selector: 'app-listing-place-media',
  standalone: true,
  imports: [MapPicker],
  templateUrl: './listing-place-media.html',
  styleUrl: './listing-place-media.scss'
})
export class ListingPlaceMedia implements OnInit {
  readonly listing = input.required<PlaceMediaListing>();

  /** The listing's status; a place can only be changed on a draft. */
  readonly status = input<string>('Draft');

  /** The listing as the server holds it after a change. */
  readonly changed = output<ProviderListing>();

  private readonly service = inject(ProviderPlaceMediaService);
  private readonly listings = inject(ProviderListingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly places = signal<readonly ProviderPlace[]>([]);
  readonly placesFailed = signal(false);
  readonly selectedPlaceId = signal<string>('');
  readonly savingPlace = signal(false);
  readonly placeMessage = signal<string | null>(null);

  readonly media = signal<readonly ProviderListingMedia[]>([]);
  readonly thumbnails = signal<Readonly<Record<string, string>>>({});

  readonly pendingFile = signal<File | null>(null);
  readonly pendingPreview = signal<string | null>(null);
  readonly uploading = signal(false);
  readonly mediaMessage = signal<string | null>(null);
  readonly mediaError = signal(false);

  readonly currentPlaceName = computed(() => {
    const id = this.listing().attractionId;
    if (!id) {
      return null;
    }

    return (
      this.places().find(
        place => place.attractionId.toLowerCase() === id.toLowerCase()
      )?.name ?? 'Selected place'
    );
  });

  readonly placeChanged = computed(
    () =>
      this.selectedPlaceId().toLowerCase() !==
      (this.listing().attractionId ?? '').toLowerCase()
  );

  constructor() {
    // Keep the dropdown in step when the page hands in a newer listing.
    effect(() => {
      this.selectedPlaceId.set(this.listing().attractionId ?? '');
    });

    this.destroyRef.onDestroy(() => {
      this.revokeAll();
    });
  }

  ngOnInit(): void {
    this.searchPlaces('');
    this.loadMedia();
  }

  searchPlaces(term: string): void {
    this.service
      .searchPlaces(term)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: places => {
          this.places.set(places);
          this.placesFailed.set(false);
        },
        error: () => this.placesFailed.set(true)
      });
  }

  onSearch(event: Event): void {
    this.searchPlaces((event.target as HTMLInputElement).value);
  }

  onPlaceSelected(event: Event): void {
    this.selectedPlaceId.set((event.target as HTMLSelectElement).value);
    this.placeMessage.set(null);
  }

  savePlace(): void {
    const listing = this.listing();
    if (this.savingPlace() || !this.placeChanged()) {
      return;
    }

    this.savingPlace.set(true);
    this.placeMessage.set(null);

    this.service
      .setPlace(
        listing.listingId,
        this.selectedPlaceId() || null,
        listing.version
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingPlace.set(false);
          this.placeMessage.set(
            this.selectedPlaceId() ? 'Place saved.' : 'Place removed.'
          );
          this.refreshListing();
        },
        error: (error: unknown) => {
          // The form keeps the traveler's choice so the save can be retried.
          this.savingPlace.set(false);
          this.placeMessage.set(this.explain(error, 'The place was not saved.'));
        }
      });
  }

  /** Pin chosen on the map but not saved yet (null = none chosen). */
  readonly pendingPin = signal<MapPoint | null>(null);
  readonly savingPin = signal(false);
  readonly pinMessage = signal<string | null>(null);

  /** The pin on the map: the one being chosen, otherwise the saved one. */
  readonly shownPin = computed<MapPoint | null>(() => {
    const pending = this.pendingPin();
    if (pending) return pending;
    const { latitude, longitude } = this.listing();

    return latitude != null && longitude != null ? { latitude, longitude } : null;
  });

  /** Where the map starts when there is no pin: the chosen place. */
  readonly placeFocus = computed<MapPoint | null>(() => {
    const id = this.selectedPlaceId().toLowerCase();
    if (!id) return null;
    const place = this.places().find(p => p.attractionId.toLowerCase() === id);
    return place && typeof place.latitude === 'number' && typeof place.longitude === 'number'
      ? { latitude: place.latitude, longitude: place.longitude }
      : null;
  });

  onPinPicked(point: MapPoint): void {
    this.pendingPin.set(point);
    this.pinMessage.set(null);
  }

  savePin(): void {
    const pin = this.pendingPin();
    if (!pin || this.savingPin()) {
      return;
    }

    this.savingPin.set(true);
    this.pinMessage.set(null);

    this.service
      .setLocation(this.listing().listingId, pin.latitude, pin.longitude)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingPin.set(false);
          this.pendingPin.set(null);
          this.pinMessage.set('Map location saved.');
          this.refreshListing();
        },
        error: (error: unknown) => {
          // The chosen pin stays on the map so the save can be retried.
          this.savingPin.set(false);
          this.pinMessage.set(
            this.explain(error, 'The map location was not saved.')
          );
        }
      });
  }

  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.clearPending();
    this.mediaMessage.set(null);

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/') || file.size === 0) {
      this.mediaError.set(true);
      this.mediaMessage.set('Choose an image file.');
      input.value = '';
      return;
    }

    this.mediaError.set(false);
    this.pendingFile.set(file);
    this.pendingPreview.set(URL.createObjectURL(file));
  }

  upload(): void {
    const file = this.pendingFile();
    const listing = this.listing();
    if (!file || this.uploading()) {
      return;
    }

    this.uploading.set(true);
    this.mediaMessage.set(null);
    const wasPublished = this.status() === 'Published';

    this.service
      .upload(listing.listingId, file, listing.version)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.uploading.set(false);
          this.mediaError.set(false);
          this.mediaMessage.set(
            wasPublished
              ? 'Photo uploaded and sent to the administrator. Travelers see the service again once it is approved.'
              : 'Photo uploaded.'
          );
          this.clearPending();
          this.loadMedia();
          this.refreshListing();
        },
        error: (error: unknown) => {
          // The chosen file stays selected so the upload can be retried;
          // nothing was stored, so a retry cannot duplicate the image.
          this.uploading.set(false);
          this.mediaError.set(true);
          this.mediaMessage.set(
            this.explain(error, 'The image was not uploaded.')
          );
        }
      });
  }

  cancelPending(): void {
    this.clearPending();
    this.mediaMessage.set(null);
  }

  removeMedia(item: ProviderListingMedia): void {
    const listing = this.listing();

    this.service
      .remove(listing.listingId, item.mediaId, listing.version)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.mediaError.set(false);
          this.mediaMessage.set('Image removed.');
          this.loadMedia();
          this.refreshListing();
        },
        error: (error: unknown) => {
          this.mediaError.set(true);
          this.mediaMessage.set(
            this.explain(error, 'The image was not removed.')
          );
        }
      });
  }

  private loadMedia(): void {
    const id = this.listing().listingId;

    this.service
      .listMedia(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: items => {
          this.media.set(items);
          for (const item of items) {
            this.loadThumbnail(id, item.mediaId);
          }
        },
        error: () => this.media.set([])
      });
  }

  private loadThumbnail(listingId: string, mediaId: string): void {
    if (this.thumbnails()[mediaId]) {
      return;
    }

    this.service
      .content(listingId, mediaId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob =>
          this.thumbnails.update(current => ({
            ...current,
            [mediaId]: URL.createObjectURL(blob)
          })),
        error: () => undefined
      });
  }

  private refreshListing(): void {
    this.listings
      .getOwnListing(this.listing().listingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => this.changed.emit(updated),
        error: () =>
          this.placeMessage.set(
            'Saved, but the listing could not be reloaded. Refresh the page.'
          )
      });
  }

  private clearPending(): void {
    const preview = this.pendingPreview();
    if (preview) {
      URL.revokeObjectURL(preview);
    }
    this.pendingPreview.set(null);
    this.pendingFile.set(null);
  }

  private revokeAll(): void {
    this.clearPending();
    for (const url of Object.values(this.thumbnails())) {
      URL.revokeObjectURL(url);
    }
  }

  private explain(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      switch (error.status) {
        case 400:
          return 'The server did not accept this. Check the choice and try again.';
        case 409:
          return 'This listing changed in the meantime. Reload the page and try again.';
        case 413:
          return 'That image is too large.';
        case 415:
          return 'That file type is not allowed. Use an allowed image type.';
        case 503:
          return 'Image storage is not available right now. Try again later.';
        default:
          return fallback;
      }
    }

    return fallback;
  }
}
