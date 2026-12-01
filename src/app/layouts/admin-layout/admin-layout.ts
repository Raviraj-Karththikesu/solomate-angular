import { AdminSidebar } from './admin-sidebar';
import { AdminUserSearch, MAX_USER_SEARCH_LENGTH } from '../../features/admin/users/admin-user-search';
import { ConfirmationDialog } from '../../shared/components/confirmation-dialog/confirmation-dialog';
import { FormsModule, NgForm } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { ROLES } from '../../core/models/auth.models';
import { validReportId } from '../../features/admin/reports/admin-reports.models';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, ViewChild, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'sm-admin-layout',
  imports: [RouterLink, RouterOutlet, FormsModule, ConfirmationDialog, AdminSidebar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayout {
  protected readonly mobileNavOpen = signal(false);

  protected readonly notificationOpen = signal(false);

  protected readonly accountOpen = signal(false);

  @ViewChild('accountButton')
  private accountButton?: ElementRef<HTMLButtonElement>;

  @ViewChild('accountArea')
  private accountArea?: ElementRef<HTMLElement>;

  @ViewChild('notificationArea')
  private notificationArea?: ElementRef<HTMLElement>;


  @ViewChild('signOutDialog')
  private signOutDialog?: ConfirmationDialog;

  private signOutSession?: ReturnType<AuthService['currentState']>;

  protected cancelSignOut(): void {
    this.signOutSession = undefined;
  }

  protected readonly signOutPending = signal(false);
  protected readonly signOutMessage = signal('');
  protected readonly signOutRedirectRequired = signal(false);

  protected openSignOut(): void {
    if (this.signOutPending()) return;

    this.signOutSession = undefined;
    this.signOutMessage.set('');

    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      this.signOutMessage.set(
        'Administrator access is required.',
      );
      return;
    }

    this.closeNotifications();
    this.closeAccount(true);

    if (!this.signOutDialog) return;

    this.signOutSession = session;
    this.signOutDialog.open();
  }

  protected async confirmSignOut(): Promise<void> {
    if (this.signOutPending()) return;

    const session = this.auth.currentState();
    const confirmedSession = this.signOutSession;

    this.signOutSession = undefined;

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      this.signOutDialog?.close();
      this.signOutMessage.set(
        'Administrator access is required.',
      );
      return;
    }

    if (session !== confirmedSession) {
      this.signOutDialog?.close();

      this.signOutMessage.set(
        'Your session changed. Please open sign-out again.',
      );

      return;
    }

    this.signOutPending.set(true);
    this.signOutMessage.set('');
    this.signOutRedirectRequired.set(false);

    try {
      let serverConfirmed = false;

      try {
        if (typeof this.auth.logout === 'function') {
          const result = await this.auth.logout();
          serverConfirmed = result.ok;
        }
      } catch {
        // Never expose raw authentication errors.
      }

      this.signOutDialog?.close();

      if (this.auth.currentState().status !== 'anonymous') {
        this.signOutMessage.set(
          'Sign-out was not completed. Please try again.',
        );
        return;
      }

      this.clearGlobalSearchInput();
      this.searchError.set('');
      this.closeNotifications();
      this.closeAccount();

      const notice = serverConfirmed
        ? 'Sign-out completed.'
        : 'Local session cleared. Server logout was not confirmed.';

      this.signOutRedirectRequired.set(true);

      try {
        const navigated = await this.router.navigateByUrl(
          '/login',
          {
            replaceUrl: true,
            state: { signOutNotice: notice },
          },
        );

        if (!navigated) {
          this.signOutMessage.set(
            notice + ' Continue to sign-in.',
          );
        }
      } catch {
        this.signOutMessage.set(
          notice + ' Continue to sign-in.',
        );
      }
    } finally {
      this.signOutPending.set(false);
    }
  }

  protected toggleAccount(): void {
    this.closeNotifications();
    this.accountOpen.update(open => !open);
  }

  private closeAccount(restoreFocus = false): void {
    if (!this.accountOpen()) return;

    this.accountOpen.set(false);

    if (restoreFocus) {
      this.accountButton?.nativeElement.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  protected onHeaderOutsideClick(event: MouseEvent): void {
    const target = event.target;

    if (!(target instanceof Node)) return;

    if (
      this.accountOpen() &&
      !this.accountArea?.nativeElement.contains(target)
    ) {
      this.closeAccount();
    }

    if (
      this.notificationOpen() &&
      !this.notificationArea?.nativeElement.contains(target)
    ) {
      this.closeNotifications();
    }
  }


  @ViewChild('notificationButton')
  private notificationButton?: ElementRef<HTMLButtonElement>;

  protected toggleNotifications(): void {
    this.closeAccount();
    this.notificationOpen.update(open => !open);
  }

  private closeNotifications(restoreFocus = false): void {
    if (!this.notificationOpen()) return;

    this.notificationOpen.set(false);

    if (restoreFocus) {
      this.notificationButton?.nativeElement.focus();
    }
  }

  @ViewChild(AdminSidebar) private sidebar?: AdminSidebar;
  private readonly router = inject(Router);

  private readonly auth = inject(AuthService);
  private readonly userSearch = inject(AdminUserSearch);
  private readonly changeDetector = inject(ChangeDetectorRef);

  @ViewChild(NgForm)
  private headerSearchForm?: NgForm;
  private isUserList(): boolean {
    return this.router.isActive('/admin/users', {
      paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored',
    });
  }

  protected searchText = '';
  protected searchScope: 'users' | 'reports' = 'users';

  protected readonly searchError = signal('');
  protected readonly searchPending = signal(false);

  private clearGlobalSearchInput(): void {
    this.searchText = '';

    // Explicitly clear the form control and rendered input,
    // even when the bound model already appears unchanged.
    this.headerSearchForm?.controls['globalSearch']?.setValue('', {
      emitEvent: false,
      emitViewToModelChange: false,
    });

    this.changeDetector.markForCheck();
  }

  protected clearSearchError(): void {
    this.searchError.set('');
  }

  protected async submitGlobalSearch(): Promise<void> {
    if (this.searchPending()) return;

    this.searchError.set('');

    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      this.searchError.set('Administrator access is required.');
      return;
    }

    const value = this.searchText.trim();

    if (!value) {
      this.searchError.set('Enter a search value.');
      return;
    }

    if (
      this.searchScope !== 'users' &&
      this.searchScope !== 'reports'
    ) {
      this.searchError.set('Select a valid search type.');
      return;
    }

    if (value.length > MAX_USER_SEARCH_LENGTH) {
      this.searchError.set('Enter no more than 80 characters.');
      return;
    }

    this.searchPending.set(true);

    try {
      let navigated: boolean;

      if (this.searchScope === 'users') {
        navigated = this.isUserList() || await this.router.navigate(['/admin/users']);
        if (navigated && this.isUserList() && this.auth.currentState() === session) {
          this.userSearch.publish(value, session);
        }
      } else if (validReportId(value)) {
        navigated = await this.router.navigate(
          ['/admin/reports', value],
        );
      } else {
        navigated = await this.router.navigate(
          ['/admin/reports'],
          {
            queryParams: { category: value },
          },
        );
      }

      if (
        this.auth.currentState() !== session
      ) {
        this.clearGlobalSearchInput();
        this.searchError.set('');
        return;
      }

      if (!navigated) {
        this.searchError.set(
          'Search navigation was not completed.',
        );
        return;
      }

      this.clearGlobalSearchInput();
      this.closeMobileNav();
    } catch {
      if (this.auth.currentState() !== session) {
        this.clearGlobalSearchInput();
        this.searchError.set('');
        return;
      }
      this.searchError.set(
        'Search could not be completed. Please try again.',
      );
    } finally {
      this.searchPending.set(false);
    }
  }


  protected readonly breadcrumbLabel = signal(
    this.resolveBreadcrumb(this.router.url)
  );

  private resolveBreadcrumb(url: string): string {
    const path = url.split(/[?#]/, 1)[0];
    const segments = path.split('/').filter(Boolean);

    if (segments[0] !== 'admin') {
      return 'Administration';
    }

    const section = segments[1];
    const detail = segments[2];

    switch (section) {
      case undefined:
      case 'dashboard':
        return 'Admin Dashboard';

      case 'users':
        return detail ? 'User Details' : 'User Management';

      case 'providers':
        return detail
          ? 'Provider Details'
          : 'Service Provider Management';

      case 'reports':
        return detail ? 'Report Details' : 'Report Management';

      case 'categories':
        if (detail === 'new') {
          return 'Create Service Category';
        }

        return detail
          ? 'Category Details'
          : 'Service Category Management';

      case 'audit':
        return 'Audit History';

      default:
        return 'Administration';
    }
  }

  constructor() {
    let previous = this.auth.currentState();
    effect(() => {
      this.auth.state?.();
      untracked(() => {
        const current = this.auth.currentState();
        if (current === previous) return;
        previous = current;
        this.clearGlobalSearchInput();
        this.searchError.set('');
        this.changeDetector.markForCheck();
      });
    });
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed()
    ).subscribe(event => {
      this.closeAccount();
      this.closeNotifications();
      this.breadcrumbLabel.set(
        this.resolveBreadcrumb(event.urlAfterRedirects)
      );

      this.closeMobileNav();
    });
  }

  @HostListener('document:keydown.escape')
  protected onEscapeKey(): void {
    if (this.accountOpen()) {
      this.closeAccount(true);
      return;
    }
    if (this.notificationOpen()) {
      this.closeNotifications(true);
      return;
    }
    this.closeMobileNav();
  }

  protected toggleMobileNav(): void {
    this.mobileNavOpen.update(open => !open);
  }

  protected closeMobileNav(): void {
    if (!this.mobileNavOpen()) return;
    this.mobileNavOpen.set(false);
    // A focused navigation link becomes hidden; return focus to the toggle.
    this.sidebar?.focusMobileMenu();
  }
}
