import { Component, input } from '@angular/core';

@Component({
  selector: 'app-provider-banner',
  standalone: true,
  templateUrl: './provider-banner.html',
  styleUrl: './provider-banner.scss'
})
export class ProviderBanner {

  readonly heading = input.required<string>();

  readonly description = input.required<string>();

  readonly variant =
    input<'standard' | 'profile'>('standard');

}