import { DestroyRef, Directive, ElementRef, inject, OnInit, Renderer2 } from '@angular/core';

/**
 * Adds a "Show"/"Hide" button inside a password input so people can check what
 * they typed. Usage: `<input type="password" smPasswordToggle ...>`.
 */
@Directive({ selector: 'input[smPasswordToggle]' })
export class PasswordToggle implements OnInit {
  readonly #input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  readonly #renderer = inject(Renderer2);
  readonly #destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const input = this.#input;
    const parent = input.parentNode;
    if (!parent) return;

    const wrapper: HTMLElement = this.#renderer.createElement('span');
    this.#renderer.addClass(wrapper, 'sm-password');
    this.#renderer.insertBefore(parent, wrapper, input);
    this.#renderer.appendChild(wrapper, input);

    const button: HTMLButtonElement = this.#renderer.createElement('button');
    this.#renderer.setAttribute(button, 'type', 'button');
    this.#renderer.addClass(button, 'sm-password__toggle');
    this.#renderer.appendChild(wrapper, button);

    const render = (shown: boolean) => {
      this.#renderer.setAttribute(input, 'type', shown ? 'text' : 'password');
      this.#renderer.setProperty(button, 'textContent', shown ? 'Hide' : 'Show');
      this.#renderer.setAttribute(button, 'aria-label', shown ? 'Hide password' : 'Show password');
      this.#renderer.setAttribute(button, 'aria-pressed', String(shown));
    };
    render(false);

    const stop = this.#renderer.listen(button, 'click', () => {
      render(input.type === 'password');
      input.focus();
    });
    this.#destroyRef.onDestroy(stop);
  }
}
