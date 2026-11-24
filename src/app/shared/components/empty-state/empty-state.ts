import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Button } from '../../directives/button';

export interface EmptyStateAction {
  readonly label: string;
  readonly run: () => void;
}

@Component({
  selector: 'sm-empty-state',
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="sm-state sm-state--empty">
    <ng-content select="[smEmptyIcon]" />
    <h2>{{ title() }}</h2>
    <p>{{ description() }}</p>
    @if (enabledAction(); as action) {
      <button smButton="secondary" (click)="action.run()">{{ action.label }}</button>
    }
  </div>`,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  // Supplying both a label and its handler opts the feature into the action.
  readonly action = input<EmptyStateAction | null>(null);
  protected readonly enabledAction = computed(() => {
    const action = this.action();
    return action?.label?.trim() && typeof action.run === 'function' ? action : null;
  });
}
