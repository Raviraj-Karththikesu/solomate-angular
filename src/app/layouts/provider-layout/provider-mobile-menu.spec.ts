import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { ProviderLayout } from './provider-layout';

@Component({
  standalone: true,
  template: ''
})
class TestPage {}

describe('Provider mobile navigation', () => {

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProviderLayout],
      providers: [
        provideRouter([
          {
            path: 'service-provider',
            component: TestPage
          },
          {
            path: 'service-provider/business-profile',
            component: TestPage
          }
        ])
      ]
    });
  });

  function createLayout() {

    const fixture =
      TestBed.createComponent(ProviderLayout);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const toggle = root.querySelector(
      '.mobile-menu-toggle'
    ) as HTMLButtonElement;

    return { fixture, root, toggle };

  }

  it('starts closed with six existing navigation links', () => {

    const { root, toggle } = createLayout();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');

    expect(root.querySelectorAll('.nav-item').length)
      .toBe(6);

    expect(root.querySelector('.mobile-backdrop'))
      .toBeNull();

  });

  it('opens and closes using the hamburger button', () => {

    const { fixture, root, toggle } = createLayout();

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('true');

    expect(root.querySelector('.provider-sidebar.mobile-open'))
      .not.toBeNull();

    expect(root.querySelector('.provider-workspace')?.hasAttribute('inert'))
      .toBe(true);

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');

    expect(root.querySelector('.provider-workspace')?.hasAttribute('inert'))
      .toBe(false);

  });

  it('closes on backdrop activation', () => {

    const { fixture, root, toggle } = createLayout();

    toggle.click();
    fixture.detectChanges();

    const backdrop = root.querySelector(
      '.mobile-backdrop'
    ) as HTMLButtonElement;

    backdrop.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.mobileMenuOpen())
      .toBe(false);

  });

  it('closes with Escape', () => {

    const { fixture, toggle } = createLayout();

    toggle.click();
    fixture.detectChanges();

    toggle.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true
    }));

    fixture.detectChanges();

    expect(fixture.componentInstance.mobileMenuOpen())
      .toBe(false);

  });

  it('closes on navigation and desktop viewport transition', async () => {

    const { fixture, root, toggle } = createLayout();

    toggle.click();
    fixture.detectChanges();

    const link = root.querySelector(
      'a[href="/service-provider/business-profile"]'
    ) as HTMLAnchorElement;

    expect(link).not.toBeNull();

    link.click();

    await fixture.whenStable();

    fixture.detectChanges();

    expect(fixture.componentInstance.mobileMenuOpen())
      .toBe(false);

    expect(TestBed.inject(Router).url)
      .toBe('/service-provider/business-profile');

    toggle.click();
    fixture.detectChanges();

    fixture.componentInstance.onViewportResize({
      target: { innerWidth: 1024 }
    } as unknown as Event);

    fixture.detectChanges();

    expect(fixture.componentInstance.mobileMenuOpen())
      .toBe(false);

  });

});