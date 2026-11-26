import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BusinessProfile } from '../business-profile/business-profile';

@Component({
  selector: 'app-business-setup',
  standalone: true,
  imports: [BusinessProfile, RouterLink],
  template: `
    <app-business-profile [setupMode]="true" />

    <footer class="setup-footer">

      <a routerLink="/service-provider/verification"
         class="cancel-link">
        View verification requirements
      </a>

      <p role="status">
        Business draft registration requires a verified provider account.
        Evidence submission remains unavailable.
      </p>

      <a routerLink="/service-provider/business-profile"
         class="cancel-link">
        Cancel
      </a>

    </footer>
  `,
  styles: [`
    .setup-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 16px;
      margin-top: 20px;
    }

    .setup-footer p {
      margin: 0;
      color: var(--sm-text-secondary);
      font-size: 12px;
    }

    .cancel-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 20px;
      border: 1px solid var(--sm-border);
      border-radius: 7px;
      background: var(--sm-surface);
      color: var(--sm-forest);
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
    }

    .cancel-link:hover {
      background: var(--sm-sage);
    }

    .cancel-link:focus-visible {
      outline: 2px solid var(--sm-emerald);
      outline-offset: 2px;
    }
  `]
})
export class BusinessSetup {}
