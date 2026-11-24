import { TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

function setup(
  currentPage: number,
  pageSize: number,
  totalItems: number,
  pageSizes: number[] = [],
) {
  const fixture = TestBed.createComponent(Pagination);
  for (const [name, value] of Object.entries({ currentPage, pageSize, totalItems, pageSizes }))
    fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  const [previous, next, go] = el.querySelectorAll('button');
  const pageChange = vi.fn();
  fixture.componentInstance.pageChange.subscribe(pageChange);
  return { fixture, el, previous, next, go, pageChange };
}

describe('Pagination', () => {
  it.each([
    [1, 10, 0, '0 items', true, true],
    [1, 10, 4, 'Page 1 of 1', true, true],
    [-3, 10, 20, 'Page 1 of 2', true, false],
    [99, 10, 21, 'Page 3 of 3', false, true],
    [NaN, 0, 11, 'Page 1 of 2', true, false],
    [2, 3, -1, '0 items', true, true],
    [2, 3, Infinity, '0 items', true, true],
    [1.5, 2.5, 10, 'Page 1 of 1', true, true],
  ] as const)('normalizes page %s, size %s, count %s', (page, size, total, text, first, last) => {
    const { el, previous, next, pageChange } = setup(page, size, total);
    expect(el.querySelector('[role=status]')?.textContent.trim()).toBe(text);
    expect(previous.disabled).toBe(first);
    expect(next.disabled).toBe(last);
    if (first) previous.click();
    if (last) next.click();
    expect(pageChange).not.toHaveBeenCalled();
    if (first && last) expect(el.querySelector('input')).toBeNull();
  });
  it('emits one-based previous, next and direct selections without mutating input state', () => {
    const { fixture, el, previous, next, go, pageChange } = setup(2, 10, 55);
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('Pagination');
    previous.click();
    next.click();
    const input = el.querySelector('input')!;
    expect(input.labels?.[0].textContent).toContain('Go to page');
    input.value = '5';
    go.click();
    input.value = '4';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (const value of ['', '2', '1.2', '-1', '10']) {
      input.value = value;
      go.click();
    }
    expect(pageChange.mock.calls).toEqual([[1], [3], [5], [4]]);
    expect(input.value).toBe('2');
    fixture.componentRef.setInput('currentPage', 5);
    fixture.detectChanges();
    expect(input.value).toBe('5');
  });
  it('keeps selection bounded even for a very large result count', () => {
    const { el } = setup(1, 1, Number.MAX_SAFE_INTEGER);
    expect(el.querySelectorAll('button')).toHaveLength(3);
    expect(el.querySelector('input')?.max).toBe(String(Number.MAX_SAFE_INTEGER));
    expect(el.querySelector('select')).toBeNull();
  });
  it('filters optional sizes and emits only a distinct supported size', () => {
    const { fixture, el, pageChange } = setup(2, 10, 80, [25, -2, 25, 50, NaN]);
    const select = el.querySelector('select')!;
    expect(select.labels?.[0].textContent).toContain('Items per page');
    expect(Array.from(select.options, (option) => option.value)).toEqual(['10', '25', '50']);
    const changed = vi.fn();
    fixture.componentInstance.pageSizeChange.subscribe(changed);
    select.value = '10';
    select.dispatchEvent(new Event('change'));
    select.value = '25';
    select.dispatchEvent(new Event('change'));
    expect(changed.mock.calls).toEqual([[25]]);
    expect(pageChange).not.toHaveBeenCalled();
    fixture.componentRef.setInput('pageSize', 25);
    fixture.detectChanges();
    expect(select.value).toBe('25');
  });
});
