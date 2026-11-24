import { TestBed } from '@angular/core/testing';
import { ConfirmationDialog } from './confirmation-dialog';

function setup() {
  const fixture = TestBed.createComponent(ConfirmationDialog);
  fixture.componentRef.setInput('title', 'Remove item?');
  fixture.componentRef.setInput('description', 'This change affects the selected item.');
  fixture.detectChanges();
  const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
  // jsdom has no native top layer. Exercise our open/close and event code only.
  Object.defineProperties(dialog, {
    showModal: {
      value: vi.fn(() => {
        dialog.open = true;
      }),
    },
    close: {
      value: vi.fn(() => {
        dialog.open = false;
      }),
    },
  });
  const [cancel, confirm] = dialog.querySelectorAll('button');
  const trigger = document.createElement('button');
  document.body.append(trigger);
  trigger.focus();
  fixture.componentInstance.open();
  return { fixture, component: fixture.componentInstance, dialog, trigger, cancel, confirm };
}

describe('ConfirmationDialog', () => {
  it('opens modally, names and describes itself, initially focuses cancel and restores the opener', () => {
    const { fixture, component, dialog, cancel, trigger } = setup();
    const byId = (name: string) =>
      document.getElementById(dialog.getAttribute(name)!)?.textContent?.trim();
    expect(byId('aria-labelledby')).toBe('Remove item?');
    expect(byId('aria-describedby')).toBe('This change affects the selected item.');
    expect(document.activeElement).toBe(cancel);
    component.open();
    expect(dialog.showModal).toHaveBeenCalledOnce();
    component.close();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
    fixture.destroy();
  });
  it('keeps focus on the dialog heading when the owner starts pending work', () => {
    const { fixture, component, dialog, cancel, confirm, trigger } = setup();
    fixture.componentRef.setInput('pending', true);
    fixture.detectChanges();
    expect(document.activeElement).toBe(dialog.querySelector('h2'));
    expect(cancel.disabled).toBe(true);
    expect(confirm.disabled).toBe(true);
    cancel.click();
    expect(dialog.open).toBe(true);
    component.close();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
  it.each(['normal', 'destructive'])(
    'emits confirm once per attempt with the %s variant',
    (variant) => {
      const { fixture, component, dialog, confirm, trigger } = setup();
      fixture.componentRef.setInput('variant', variant);
      fixture.componentRef.setInput('confirmLabel', 'Proceed');
      fixture.detectChanges();
      expect(confirm.textContent.trim()).toBe('Proceed');
      expect(confirm.classList.contains('sm-button--danger')).toBe(variant === 'destructive');
      const action = vi.fn();
      component.confirm.subscribe(action);
      confirm.click();
      confirm.click();
      expect(action).toHaveBeenCalledOnce();
      fixture.componentRef.setInput('pending', true);
      fixture.detectChanges();
      expect(confirm.disabled).toBe(true);
      expect(confirm.getAttribute('aria-busy')).toBe('true');
      expect(dialog.querySelector('[role=status]')?.textContent).toContain('Working');
      const event = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(dialog.open).toBe(true);
      fixture.componentRef.setInput('pending', false);
      fixture.detectChanges();
      confirm.click();
      expect(action).toHaveBeenCalledTimes(2);
      fixture.destroy();
      expect(document.activeElement).toBe(trigger);
      trigger.remove();
    },
  );
  it.each(['escape', 'button'])('cancels via %s exactly once without confirmation', (method) => {
    const { fixture, component, dialog, cancel, trigger } = setup();
    fixture.componentRef.setInput('cancelLabel', 'Keep item');
    fixture.detectChanges();
    expect(cancel.textContent.trim()).toBe('Keep item');
    const cancelled = vi.fn(),
      confirmed = vi.fn();
    component.cancel.subscribe(cancelled);
    component.confirm.subscribe(confirmed);
    if (method === 'escape') dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    else cancel.click();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).toBe(false);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(confirmed).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
