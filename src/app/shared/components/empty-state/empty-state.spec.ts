import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyState, type EmptyStateAction } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `<sm-empty-state
    title="Empty collection"
    description="Add the first item."
    [action]="action"
  >
    <span smEmptyIcon aria-hidden="true">◇</span></sm-empty-state
  >`,
})
class Host {
  action: EmptyStateAction | null = null;
}

describe('EmptyState', () => {
  it('renders heading, description and projected icon without an implicit action', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h2')?.textContent).toBe('Empty collection');
    expect(el.querySelector('p')?.textContent).toBe('Add the first item.');
    expect(el.querySelector('[smEmptyIcon]')).toBeTruthy();
    expect(el.querySelector('button')).toBeNull();
  });
  it('runs only an explicitly supplied labeled action', () => {
    const fixture = TestBed.createComponent(Host);
    const run = vi.fn();
    fixture.componentInstance.action = { label: 'Add item', run };
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.textContent.trim()).toBe('Add item');
    expect(run).not.toHaveBeenCalled();
    button.click();
    expect(run).toHaveBeenCalledOnce();
    fixture.componentInstance.action = { label: '', run };
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });
});
