import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'sm-route-status',
  imports: [RouterLink],
  template: `
    <main class="route-status">
      <section class="sm-card panel">
        <p class="brand">SoloMate</p>
        <h1>{{ heading }}</h1>
        <p>{{ message }}</p>

        @if (showLoginLink) {
          <a routerLink="/login">Return to sign-in</a>
        }
      </section>
    </main>
  `,
  styles: `
    .route-status {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      box-sizing: border-box;
    }

    .panel {
      width: min(100%, 540px);
      padding: 32px;
      box-sizing: border-box;
      background: #fff;
      border: 1px solid #DFE7DF;
      border-radius: 16px;
    }

    .brand {
      color: #073F2C;
      font-weight: 700;
      font-size: 24px;
    }

    h1 {
      color: #132D24;
    }
  `,
})
export class RouteStatus {
  private readonly route = inject(ActivatedRoute);

  readonly heading =
    this.route.snapshot.data['heading'] ?? 'SoloMate';

  readonly message =
    this.route.snapshot.data['message'] ?? 'Unavailable.';

  readonly showLoginLink =
    this.route.snapshot.data['showLoginLink'] === true;
}
