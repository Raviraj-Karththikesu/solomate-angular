import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { ProviderBanner } from './provider-banner';

@Component({
  standalone: true,
  imports: [ProviderBanner],
  template: `
    <app-provider-banner
      variant="profile"
      heading="Business Profile"
      description="Manage permitted business information.">

      <a href="#business-setup" class="setup-navigation">
        Business setup
      </a>

    </app-provider-banner>
  `
})
class ProfileBannerHost {}

describe('ProviderBanner', () => {

  it('renders the existing standard banner structure', () => {

    const fixture = TestBed.createComponent(ProviderBanner);

    fixture.componentRef.setInput(
      'heading',
      'My Listings'
    );

    fixture.componentRef.setInput(
      'description',
      'Manage and track your own eligible listings.'
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(
      root.querySelector('header.hero-banner')
    ).not.toBeNull();

    expect(
      root.querySelector('.hero-content h1')?.textContent
    ).toBe('My Listings');

    expect(
      root.querySelector('.hero-content p')?.textContent
    ).toBe('Manage and track your own eligible listings.');

    expect(
      root.querySelector('.eyebrow')?.textContent?.trim()
    ).toBe('SOLOMATE - SERVICE PROVIDER');

  });

  it('preserves the profile variant and projected navigation', () => {

    const fixture =
      TestBed.createComponent(ProfileBannerHost);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const content = root.querySelector(
      'header.profile-banner .banner-content'
    );

    expect(content).not.toBeNull();

    expect(content?.querySelector('h1')?.textContent)
      .toBe('Business Profile');

    expect(content?.querySelector('a.setup-navigation')?.textContent?.trim())
      .toBe('Business setup');

    expect(content?.querySelector('p')?.textContent)
      .toBe('Manage permitted business information.');

    expect(
      Array.from(content?.children ?? []).map(
        element => element.tagName
      )
    ).toEqual(['SPAN', 'H1', 'A', 'P']);

    expect(root.querySelector('header.hero-banner'))
      .toBeNull();

  });

  it('supports dynamic setup and profile headings', () => {

    const fixture = TestBed.createComponent(ProviderBanner);

    fixture.componentRef.setInput('variant', 'profile');

    fixture.componentRef.setInput(
      'heading',
      'Business Setup'
    );

    fixture.componentRef.setInput(
      'description',
      'Set up your business identity for administrator review.'
    );

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent)
      .toBe('Business Setup');

    fixture.componentRef.setInput(
      'heading',
      'Business Profile'
    );

    fixture.componentRef.setInput(
      'description',
      'Manage permitted business information.'
    );

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1').textContent)
      .toBe('Business Profile');

    expect(fixture.nativeElement.querySelector('p').textContent)
      .toBe('Manage permitted business information.');

    expect(
      fixture.nativeElement.querySelectorAll('h1').length
    ).toBe(1);

  });

});