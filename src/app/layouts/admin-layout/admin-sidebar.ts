import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  input,
  output,
} from '@angular/core';

import {
  RouterLink,
  RouterLinkActive,
} from '@angular/router';

@Component({
  selector: 'aside[smAdminSidebar]',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-sidebar.html',
  styleUrl: './admin-sidebar.scss',
})
export class AdminSidebar {
  readonly mobileNavOpen = input.required<boolean>();

  readonly toggleRequested = output<void>();
  readonly closeRequested = output<void>();

  @ViewChild('mobileMenuButton')
  private menuButton?: ElementRef<HTMLButtonElement>;

  protected toggleMobileNav(): void {
    this.toggleRequested.emit();
  }

  protected closeMobileNav(): void {
    this.closeRequested.emit();
  }

  focusMobileMenu(): void {
    this.menuButton?.nativeElement.focus();
  }
}