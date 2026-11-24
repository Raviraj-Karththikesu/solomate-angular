import { TestBed } from '@angular/core/testing';
import { LoadingIndicator } from './loading-indicator';

describe('LoadingIndicator', () => {
  it.each(['inline', 'section'])('announces configurable text in %s mode', (mode) => {
    const fixture = TestBed.createComponent(LoadingIndicator);
    fixture.componentRef.setInput('presentation', mode);
    fixture.componentRef.setInput('text', 'Loading results');
    fixture.detectChanges();
    const status: HTMLElement = fixture.nativeElement.querySelector('[role=status]');
    expect(status.textContent.trim()).toBe('Loading results');
    expect(status.getAttribute('aria-atomic')).toBe('true');
    expect(status.classList.contains('sm-state--loading')).toBe(mode === 'section');
    expect(status.querySelector('[aria-hidden=true]')).toBeTruthy();
    fixture.componentRef.setInput('text', ' ');
    fixture.detectChanges();
    expect(status.textContent.trim()).toBe('Loading…');
  });
});
