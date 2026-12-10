import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PasswordToggle } from './password-toggle';

@Component({
  imports: [PasswordToggle],
  template: `<label for="pw">Password</label><input id="pw" type="password" smPasswordToggle />`,
})
class Host {}

describe('PasswordToggle', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    return {
      input: root.querySelector('input') as HTMLInputElement,
      button: root.querySelector('button.sm-password__toggle') as HTMLButtonElement,
    };
  }

  it('starts hidden with a Show button that does not submit forms', () => {
    const { input, button } = setup();
    expect(input.type).toBe('password');
    expect(button.type).toBe('button');
    expect(button.textContent).toBe('Show');
    expect(button.getAttribute('aria-label')).toBe('Show password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(input.parentElement?.classList).toContain('sm-password');
  });

  it('shows and hides the password', () => {
    const { input, button } = setup();
    button.click();
    expect(input.type).toBe('text');
    expect(button.textContent).toBe('Hide');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(input.type).toBe('password');
    expect(button.textContent).toBe('Show');
  });
});
