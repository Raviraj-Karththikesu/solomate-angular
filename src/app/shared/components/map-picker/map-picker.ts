import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

export interface MapPoint {
  readonly latitude: number;
  readonly longitude: number;
}

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
/** Sri Lanka, where SoloMate places are. */
const DEFAULT_CENTER: MapPoint = { latitude: 7.8731, longitude: 80.7718 };

function toWorld(point: MapPoint, zoom: number): { x: number; y: number } {
  const scale = TILE * 2 ** zoom;
  const lat = Math.max(-85.05112878, Math.min(85.05112878, point.latitude));
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

function toPoint(x: number, y: number, zoom: number): MapPoint {
  const scale = TILE * 2 ** zoom;
  const longitude = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const latitude = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return {
    latitude: Math.round(latitude * 1e6) / 1e6,
    longitude: Math.round((((longitude + 540) % 360) - 180) * 1e6) / 1e6,
  };
}

/**
 * Click-to-pin map (OpenStreetMap tiles, no API key and no extra library).
 * Drag to move, use + / - to zoom, click to drop the pin.
 */
@Component({
  selector: 'sm-map-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="map"
      [style.height.px]="height()"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="dragging = null"
      role="application"
      aria-label="Map. Click to place the pin."
    >
      @for (tile of tiles(); track tile.key) {
        <img
          class="tile"
          [src]="tile.src"
          [style.left.px]="tile.left"
          [style.top.px]="tile.top"
          alt=""
          draggable="false"
          referrerpolicy="no-referrer-when-downgrade"
        />
      }
      @if (pin(); as p) {
        <span class="pin" [style.left.px]="p.left" [style.top.px]="p.top" aria-hidden="true"
          >📍</span
        >
      }
      <div class="zoom">
        <button type="button" aria-label="Zoom in" (pointerdown)="$event.stopPropagation()" (click)="zoomBy(1)">+</button>
        <button type="button" aria-label="Zoom out" (pointerdown)="$event.stopPropagation()" (click)="zoomBy(-1)">−</button>
      </div>
      <span class="credit">© OpenStreetMap contributors</span>
    </div>
    <p class="hint">
      @if (value(); as v) {
        Pin: {{ v.latitude.toFixed(6) }}, {{ v.longitude.toFixed(6) }}
      } @else if (!readonly()) {
        Click the map to place the pin.
      } @else {
        No location set.
      }
    </p>
  `,
  styles: `
    :host { display: block; }
    .map {
      position: relative;
      overflow: hidden;
      border-radius: 12px;
      border: 1px solid var(--sm-border, #d9dfd6);
      background: #e8eee6;
      cursor: crosshair;
      touch-action: none;
      user-select: none;
    }
    .tile { position: absolute; width: 256px; height: 256px; pointer-events: none; }
    .pin {
      position: absolute;
      font-size: 30px;
      line-height: 1;
      transform: translate(-50%, -100%);
      pointer-events: none;
    }
    .zoom { position: absolute; top: 8px; right: 8px; display: flex; flex-direction: column; gap: 4px; }
    .zoom button {
      width: 32px; height: 32px; border-radius: 8px; border: 1px solid #ccc;
      background: #fff; font-size: 18px; cursor: pointer;
    }
    .credit {
      position: absolute; right: 0; bottom: 0; padding: 1px 6px;
      background: rgba(255, 255, 255, 0.8); font-size: 11px;
    }
    .hint { margin: 6px 0 0; font-size: 13px; color: var(--sm-text-secondary, #5b6660); }
  `,
})
export class MapPicker {
  /** Current pin, or null when none is set yet. */
  readonly value = input<MapPoint | null>(null);
  readonly height = input(280);
  /** Where to look when there is no pin yet (e.g. the linked place). */
  readonly focus = input<MapPoint | null>(null);
  /** View only: clicking does not move the pin. */
  readonly readonly = input(false);
  readonly picked = output<MapPoint>();

  protected readonly zoom = signal(8);
  protected readonly center = signal<MapPoint>(DEFAULT_CENTER);
  private readonly width = signal(600);
  protected dragging: { x: number; y: number; moved: boolean } | null = null;
  private lastValueKey = '';

  constructor() {
    // Keep the tile grid as wide as the map box (the page decides its width).
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const measure = () => {
        const w = host.getBoundingClientRect().width;
        if (w > 0) this.width.set(w);
      };
      measure();
      if (typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(measure);
        observer.observe(host);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });

    // Re-centre when the pin is set from outside (typing coordinates, opening a form).
    effect(() => {
      const v = this.value();
      const key = v ? `${v.latitude},${v.longitude}` : '';
      if (key === this.lastValueKey) return;
      this.lastValueKey = key;
      if (v) {
        this.center.set(v);
        if (this.zoom() < 13) this.zoom.set(14);
      }
    });

    // With no pin, start at the focus point (re-centres when it changes).
    let lastFocusKey = '';
    effect(() => {
      const f = this.focus();
      const key = f ? `${f.latitude},${f.longitude}` : '';
      if (key === lastFocusKey) return;
      lastFocusKey = key;
      if (f && !untracked(() => this.value())) {
        this.center.set(f);
        if (untracked(() => this.zoom()) < 13) this.zoom.set(14);
      }
    });
  }

  protected readonly tiles = computed(() => {
    const zoom = this.zoom();
    const c = toWorld(this.center(), zoom);
    const w = this.width();
    const h = this.height();
    const left = c.x - w / 2;
    const top = c.y - h / 2;
    const count = 2 ** zoom;
    const result: { key: string; src: string; left: number; top: number }[] = [];

    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + h) / TILE); ty++) {
      if (ty < 0 || ty >= count) continue;
      for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++) {
        const wrapped = ((tx % count) + count) % count;
        result.push({
          key: `${zoom}/${tx}/${ty}`,
          src: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
          left: tx * TILE - left,
          top: ty * TILE - top,
        });
      }
    }
    return result;
  });

  protected readonly pin = computed(() => {
    const v = this.value();
    if (!v) return null;
    const zoom = this.zoom();
    const c = toWorld(this.center(), zoom);
    const p = toWorld(v, zoom);
    return { left: p.x - c.x + this.width() / 2, top: p.y - c.y + this.height() / 2 };
  });

  protected zoomBy(delta: number): void {
    this.zoom.set(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom() + delta)));
  }

  protected down(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.width > 0) this.width.set(box.width);
    this.dragging = { x: event.clientX, y: event.clientY, moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected move(event: PointerEvent): void {
    const drag = this.dragging;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = true;
    const zoom = this.zoom();
    const c = toWorld(this.center(), zoom);
    this.center.set(toPoint(c.x - dx, c.y - dy, zoom));
    drag.x = event.clientX;
    drag.y = event.clientY;
  }

  protected up(event: PointerEvent): void {
    const drag = this.dragging;
    this.dragging = null;
    if (!drag || drag.moved || this.readonly()) return;

    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const zoom = this.zoom();
    const c = toWorld(this.center(), zoom);
    const point = toPoint(
      c.x + (event.clientX - box.left) - box.width / 2,
      c.y + (event.clientY - box.top) - box.height / 2,
      zoom,
    );
    this.picked.emit(point);
  }
}
