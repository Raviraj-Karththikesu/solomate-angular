import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect } from 'vitest';
import { ProviderLayout } from './provider-layout';

describe('ProviderLayout', () => {
  it('renders the provider navigation and workspace', async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderLayout],
      providers: [provideRouter([])]
    }).compileComponents();

    const fixture = TestBed.createComponent(ProviderLayout);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nav')).not.toBeNull();
    expect(root.querySelector('main')).not.toBeNull();
    expect(root.querySelector('router-outlet')).not.toBeNull();
    expect(root.textContent).toContain('Dashboard');
  });
});
