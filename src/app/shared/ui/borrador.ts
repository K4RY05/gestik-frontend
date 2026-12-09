import { AbstractControl, FormArray, FormGroup } from '@angular/forms';
import { CanDeactivateFn } from '@angular/router';

/**
 * Borradores de captura: lo que el usuario va escribiendo se guarda en este equipo
 * para que no lo pierda si sale por error, se cierra la pestaña o se va la luz.
 */
export interface Borrador<T = any> {
  fecha: string; // ISO
  valor: T;
}

export function guardarBorrador(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(clave, JSON.stringify({ fecha: new Date().toISOString(), valor }));
  } catch { /* sin almacenamiento disponible: no pasa nada */ }
}

export function leerBorrador<T = any>(clave: string): Borrador<T> | null {
  try {
    const b = JSON.parse(localStorage.getItem(clave) ?? 'null');
    return b && b.valor ? b : null;
  } catch {
    return null;
  }
}

export function borrarBorrador(clave: string): void {
  try { localStorage.removeItem(clave); } catch { /* nada */ }
}

/**
 * Carga un borrador en un formulario. Las tablas (FormArray) se ajustan al número de filas
 * del borrador usando la fábrica de filas de cada una.
 */
export function restaurarFormulario(
  form: FormGroup,
  valor: Record<string, any>,
  fabricas: Record<string, () => AbstractControl>
): void {
  for (const [key, crear] of Object.entries(fabricas)) {
    const arr = form.get(key) as FormArray | null;
    const filas = valor?.[key];
    if (!arr || !Array.isArray(filas)) continue;
    arr.clear({ emitEvent: false });
    for (let i = 0; i < Math.max(filas.length, 1); i++) arr.push(crear(), { emitEvent: false });
  }
  form.patchValue(valor);
  form.markAsDirty();
}

/** Formularios que pueden tener una captura sin guardar. */
export interface ConCaptura {
  puedeSalir(): boolean | Promise<boolean>;
}

/** Pregunta antes de salir de una pantalla con captura sin guardar. */
export const sinGuardarGuard: CanDeactivateFn<ConCaptura> = c => (c?.puedeSalir ? c.puedeSalir() : true);
