import { Directive, ElementRef, HostListener, forwardRef, inject, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Campo numérico seguro para montos y cantidades.
 * Se usa en lugar de type="number" porque ese tipo cambia el valor con la rueda del mouse
 * y acepta letras como "e", "+" o "-". Aquí solo se pueden escribir números
 * (y un punto con hasta 2 decimales en modo "decimal"). El formulario recibe un número o null.
 *
 * Uso: <input type="text" appNumero="decimal" formControlName="precio">
 *      <input type="text" appNumero="entero" formControlName="cantidad">
 */
@Directive({
  selector: 'input[appNumero]',
  host: { autocomplete: 'off', '[attr.inputmode]': "appNumero() === 'entero' ? 'numeric' : 'decimal'" },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Numero), multi: true }],
})
export class Numero implements ControlValueAccessor {
  readonly appNumero = input<'decimal' | 'entero' | ''>('decimal');

  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  private get entero(): boolean { return this.appNumero() === 'entero'; }

  writeValue(v: unknown): void {
    this.el.value = v === null || v === undefined || v === '' ? '' : String(v);
  }
  registerOnChange(fn: (v: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.el.disabled = d; }

  @HostListener('input')
  onInput(): void {
    const limpio = this.limpiar(this.el.value);
    if (limpio !== this.el.value) {
      const pos = Math.max(0, (this.el.selectionStart ?? limpio.length) - (this.el.value.length - limpio.length));
      this.el.value = limpio;
      this.el.setSelectionRange(pos, pos);
    }
    this.onChange(limpio === '' || limpio === '.' ? null : Number(limpio));
  }

  @HostListener('blur')
  onBlur(): void {
    // "12." se muestra como "12" al salir del campo
    if (this.el.value.endsWith('.')) this.el.value = this.el.value.slice(0, -1);
    this.onTouched();
  }

  private limpiar(texto: string): string {
    const t = texto.replace(',', '.');
    if (this.entero) return t.replace(/\D/g, '');
    let s = t.replace(/[^\d.]/g, '');
    const punto = s.indexOf('.');
    if (punto !== -1) s = s.slice(0, punto + 1) + s.slice(punto + 1).replace(/\./g, '').slice(0, 2);
    return s;
  }
}
