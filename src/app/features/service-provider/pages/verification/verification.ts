import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-provider-verification',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './verification.html',
  styleUrl: './verification.scss'
})
export class ProviderVerification {

  readonly evidenceTypes = [
    {
      title: 'Business registration evidence',
      description: 'Protected business registration document'
    },
    {
      title: 'Identity evidence',
      description: 'Protected identity document'
    },
    {
      title: 'Venue / category evidence',
      description: 'Required only when approved policy applies'
    }
  ];
}
