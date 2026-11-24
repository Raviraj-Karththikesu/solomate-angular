import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Button, type ButtonVariant } from './button';

@Component({
  imports: [Button],
  template: `<form (submit)="$event.preventDefault(); submissions = submissions + 1">
    <button
      [smButton]="variant()"
      [disabled]="disabled()"
      [loading]="loading()"
      [smIconLabel]="icon()"
      (click)="clicks = clicks + 1"
    >
      Action
    </button>
    <button smButton type="submit">Submit</button>
  </form>`,
})
class Host {
  readonly variant = signal<ButtonVariant>('primary');
  readonly icon = signal<string | null>(null);
  readonly disabled = signal(false);
  readonly loading = signal(false);
  clicks = 0;
  submissions = 0;
}
function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const [action, submit] = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
  return { fixture, host: fixture.componentInstance, action, submit };
}

describe('Button', () => {
  it('defaults to a native action button and preserves explicit submit', () => {
    const { host, action, submit } = setup();
    action.click();
    expect(action.type).toBe('button');
    expect(host.clicks).toBe(1);
    expect(host.submissions).toBe(0);
    submit.click();
    expect(host.submissions).toBe(1);
  });
  it.each(['primary', 'secondary', 'outline', 'danger'] as const)(
    'uses the %s design style',
    (variant) => {
      const { host, action, fixture } = setup();
      host.variant.set(variant);
      fixture.detectChanges();
      expect(action.className).toBe(
        variant === 'primary' ? 'sm-button' : 'sm-button sm-button--' + variant,
      );
    },
  );
  it('honors native disabled and suppresses repeated activation throughout loading', () => {
    const { host, action, fixture } = setup();
    host.loading.set(true);
    fixture.detectChanges();
    expect(action.disabled).toBe(true);
    expect(action.getAttribute('aria-busy')).toBe('true');
    action.click();
    action.click();
    host.disabled.set(true);
    host.loading.set(false);
    fixture.detectChanges();
    action.click();
    expect(action.hasAttribute('aria-busy')).toBe(false);
    expect(host.clicks).toBe(0);
    host.disabled.set(false);
    fixture.detectChanges();
    action.click();
    expect(host.clicks).toBe(1);
  });
  it('uses a meaningful explicit label for icon mode', () => {
    const { host, action, fixture } = setup();
    host.icon.set('  Edit  ');
    fixture.detectChanges();
    expect(action.classList.contains('sm-button--icon')).toBe(true);
    expect(action.getAttribute('aria-label')).toBe('Edit');
    host.icon.set(' ');
    expect(() => fixture.detectChanges()).toThrow(/non-empty/);
  });
});
