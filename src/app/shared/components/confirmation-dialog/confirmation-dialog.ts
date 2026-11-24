import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
} from '@angular/core';
import { Button } from '../../directives/button';

let nextDialogId = 0;

@Component({
  selector: 'sm-confirmation-dialog',
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './confirmation-dialog.html',
  styleUrl: './confirmation-dialog.scss',
})
export class ConfirmationDialog implements OnChanges, OnDestroy {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly variant = input<'normal' | 'destructive'>('normal');
  readonly pending = input(false, { transform: booleanAttribute });
  readonly confirm = output<void>();
  readonly cancel = output<void>();

  protected readonly id = 'sm-confirmation-' + ++nextDialogId;
  protected readonly submitted = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');
  private opener: HTMLElement | null = null;

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    const active = dialog.ownerDocument.activeElement;
    this.opener = active instanceof HTMLElement ? active : null;
    this.submitted.set(false);
    dialog.showModal(); // Native top layer makes the background inert.
    (this.pending() ? this.heading() : this.cancelButton()).nativeElement.focus();
  }

  // The consumer closes after success. Ending a pending attempt permits another try.
  close(): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) return;
    dialog.close();
    this.restoreFocus();
  }

  protected confirmOnce(): void {
    if (!this.dialog().nativeElement.open || this.pending() || this.submitted()) return;
    this.submitted.set(true);
    this.heading().nativeElement.focus();
    this.confirm.emit();
  }

  protected dismiss(event?: Event): void {
    event?.preventDefault();
    if (!this.dialog().nativeElement.open || this.pending()) return;
    this.close();
    this.cancel.emit();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // If the parent starts work while a button is focused, keep focus in the dialog
    // before the pending bindings disable both native buttons.
    if (changes['pending'] && this.pending() && this.opener && this.dialog().nativeElement.open) {
      this.heading().nativeElement.focus();
    }
    if (changes['pending']?.previousValue === true && !this.pending()) this.submitted.set(false);
  }

  ngOnDestroy(): void {
    // The view can be destroyed while a consumer is awaiting confirmation.
    if (this.opener) this.close();
  }

  private restoreFocus(): void {
    if (this.opener?.isConnected) this.opener.focus();
    this.opener = null;
  }
}
