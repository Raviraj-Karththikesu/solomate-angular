import { booleanAttribute, Directive, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

function iconName(value: string | null): string | null {
  if (value === null) return null;
  if (!value.trim()) throw new Error('An icon-only button requires a non-empty smIconLabel.');
  return value.trim();
}

@Directive({
  selector: 'button[smButton]',
  host: {
    class: 'sm-button',
    '[class.sm-button--secondary]': "variant() === 'secondary'",
    '[class.sm-button--outline]': "variant() === 'outline'",
    '[class.sm-button--danger]': "variant() === 'danger'",
    '[class.sm-button--icon]': 'iconLabel() !== null',
    '[attr.aria-label]': 'iconLabel() ?? accessibleLabel()',
    '[attr.aria-busy]': 'loading() ? "true" : null',
    '[style.cursor]': 'loading() ? "progress" : null',
    '[type]': 'type()',
    '[disabled]': 'disabled() || loading()',
  },
})
export class Button {
  readonly variant = input<ButtonVariant | ''>('primary', { alias: 'smButton' });
  readonly iconLabel = input(null, { alias: 'smIconLabel', transform: iconName });
  readonly accessibleLabel = input<string | null>(null, { alias: 'aria-label' });
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
}
