import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Button } from '../../directives/button';

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

// Controlled, one-based page numbers. Zero results have no selectable page.
// The consumer owns navigation, page-size resets, data fetching and cursor translation.
@Component({
  selector: 'sm-pagination',
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pagination.html',
  styleUrl: './pagination.scss',
})
export class Pagination {
  readonly currentPage = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalItems = input.required<number>();
  readonly pageSizes = input<readonly number[]>([]);
  readonly label = input('Pagination');
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly size = computed(() =>
    positiveInteger(this.pageSize()) ? this.pageSize() : 10,
  );
  protected readonly pages = computed(() =>
    positiveInteger(this.totalItems()) ? Math.ceil(this.totalItems() / this.size()) : 0,
  );
  protected readonly page = computed(() =>
    Math.min(this.pages(), positiveInteger(this.currentPage()) ? this.currentPage() : 1),
  );
  protected readonly sizes = computed(() => {
    const valid = this.pageSizes().filter(positiveInteger);
    return valid.length ? [...new Set([...valid, this.size()])].sort((a, b) => a - b) : [];
  });

  protected selectPage(page: number): void {
    if (positiveInteger(page) && page <= this.pages() && page !== this.page())
      this.pageChange.emit(page);
  }

  protected jump(input: HTMLInputElement): void {
    this.selectPage(input.valueAsNumber);
    input.value = String(this.page());
  }

  protected resize(select: HTMLSelectElement): void {
    const size = Number(select.value);
    if (size !== this.size() && this.sizes().includes(size)) this.pageSizeChange.emit(size);
    select.value = String(this.size());
  }
}
