import { AfterViewInit, Directive, ElementRef, HostListener, OnDestroy, inject, output } from '@angular/core';

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Comportamiento estándar de una ventana modal:
 * - Al abrir, lleva el cursor al primer campo (o al primer botón).
 * - Tab y Shift+Tab se quedan dentro de la ventana.
 * - Esc la cierra (emite `cerrar`).
 * - Al cerrar, el cursor regresa al botón que la abrió.
 */
@Directive({ selector: '[appDialogo]' })
export class Dialogo implements AfterViewInit, OnDestroy {
  readonly cerrar = output<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly anterior = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    setTimeout(() => {
      const raiz = this.el.nativeElement;
      const campo = raiz.querySelector<HTMLElement>('input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])');
      const primero = campo ?? this.enfocables()[0] ?? raiz;
      if (primero === raiz && !raiz.hasAttribute('tabindex')) raiz.setAttribute('tabindex', '-1');
      primero.focus();
    });
  }

  ngOnDestroy(): void {
    if (this.anterior && document.contains(this.anterior)) this.anterior.focus();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      this.cerrar.emit();
      return;
    }
    if (ev.key !== 'Tab') return;

    const lista = this.enfocables();
    if (!lista.length) { ev.preventDefault(); return; }
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    const activo = document.activeElement;

    if (ev.shiftKey && (activo === primero || !this.el.nativeElement.contains(activo))) {
      ev.preventDefault();
      ultimo.focus();
    } else if (!ev.shiftKey && activo === ultimo) {
      ev.preventDefault();
      primero.focus();
    }
  }

  private enfocables(): HTMLElement[] {
    return Array.from(this.el.nativeElement.querySelectorAll<HTMLElement>(ENFOCABLES))
      .filter(e => e.offsetParent !== null || e === document.activeElement);
  }
}
