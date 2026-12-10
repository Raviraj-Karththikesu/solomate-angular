import {
  Component,
  ElementRef,
  HostListener,
  inject,
  signal,
  viewChild
} from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';
import { SignOutButton } from '../../shared/components/sign-out-button/sign-out-button';
import { ProviderNotificationBell }
  from '../../features/service-provider/components/provider-notification-bell/provider-notification-bell';
import { ProviderChatService }
  from '../../features/service-provider/services/provider-chat.service';

@Component({
  selector: 'app-provider-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, SignOutButton, ProviderNotificationBell],
  templateUrl: './provider-layout.html',
  styleUrl: './provider-layout.scss'
})
export class ProviderLayout {
  private readonly router = inject(Router);

  /** Unread traveler messages for the Messages badge (kept current by the bell). */
  protected readonly chat = inject(ProviderChatService);

  readonly mobileMenuOpen = signal(false);

  private readonly mobileMenuToggle =
    viewChild<ElementRef<HTMLButtonElement>>(
      'mobileMenuToggle'
    );

  toggleMobileMenu(): void {

    if (this.mobileMenuOpen()) {
      this.closeMobileMenu();
      return;
    }

    this.mobileMenuOpen.set(true);

  }

  closeMobileMenu(restoreFocus = true): void {

    if (!this.mobileMenuOpen()) {
      return;
    }

    this.mobileMenuOpen.set(false);

    if (restoreFocus) {
      this.mobileMenuToggle()?.nativeElement.focus();
    }

  }

  @HostListener('window:resize', ['$event'])
  onViewportResize(event: Event): void {

    const viewport = event.target as Window | null;

    if (viewport && viewport.innerWidth > 768) {
      this.closeMobileMenu(false);
    }

  }


  get listingBreadcrumb(): string {

    const path = this.router.url.split(/[?#]/)[0];

    const base = '/service-provider/my-listings';

    if (path === `${base}/create`) {
      return 'My Listings / Create New Listing';
    }

    if (
      /^\/service-provider\/my-listings\/[^/]+\/edit$/.test(path)
    ) {
      return 'My Listings / Edit Listing';
    }

    if (
      /^\/service-provider\/my-listings\/[^/]+$/.test(path)
    ) {
      return 'My Listings / Listing Details';
    }

    return 'My Listings';

  }

  get isBusinessSetup(): boolean {
    return this.router.url.split(/[?#]/)[0]
      === '/service-provider/business-profile/setup';
  }
}
