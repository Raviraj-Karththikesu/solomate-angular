import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SignOutButton } from '../../shared/components/sign-out-button/sign-out-button';
import { AdminNotificationBell } from '../../features/admin/notifications/admin-notification-bell';

@Component({
  selector: 'sm-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, SignOutButton, AdminNotificationBell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.scss',
})
export class AdminLayout {
}
