import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Fecha local de hoy en formato AAAA-MM-DD (la del input date). */
export function hoyISO(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Vale hoy o después; al editar, también la fecha que ya tenía guardada aunque haya pasado (RN-06-02). */
export function fechaDesdeHoy(guardada: () => string | null = () => null): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    const v = c.value;
    if (!v || v >= hoyISO() || v === guardada()) return null;
    return { fechaPasada: true };
  };
}
