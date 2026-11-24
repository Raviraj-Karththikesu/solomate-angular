import { TestBed } from '@angular/core/testing';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  it.each([
    ['success', '--success'],
    ['warning', '--warning'],
    ['danger', '--error'],
    ['information', '--info'],
    ['neutral', ''],
  ])('renders %s with visible feature-supplied text', (variant, suffix) => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('text', 'Example status');
    fixture.componentRef.setInput('variant', variant);
    fixture.detectChanges();
    const badge: HTMLElement = fixture.nativeElement.querySelector('span');
    expect(badge.classList.contains('sm-badge' + suffix)).toBe(true);
    expect(badge.textContent.trim()).toBe('Example status');
    fixture.componentRef.setInput('text', 'Updated status');
    fixture.detectChanges();
    expect(badge.textContent.trim()).toBe('Updated status');
  });
});
