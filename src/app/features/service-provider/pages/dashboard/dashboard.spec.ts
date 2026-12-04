import { API_CONFIG } from '../../../../core/config/api.config';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect } from 'vitest';
import { ProviderDashboard } from './dashboard';

describe('ProviderDashboard', () => {
  it('renders dashboard sections without fabricated statistics', async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderDashboard],
      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(ProviderDashboard);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.stat-card').length).toBe(4);
    expect(root.querySelector('.hero-banner')).not.toBeNull();
    expect(root.textContent).toContain('My recent listings');
    expect(root.textContent).toContain('Admin review updates');

    const values = Array.from(
      root.querySelectorAll('.stat-information strong')
    );

    expect(values.every(
      value => value.textContent?.trim() === '—'
    )).toBe(true);
  });
});
