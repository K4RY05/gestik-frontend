import { Injectable, signal } from '@angular/core';

export type ToastTipo = 'exito' | 'error' | 'info';

export interface ToastAccion {
  texto: string;
  fn: () => void;
}

export interface ToastItem {
  id: number;
  tipo: ToastTipo;
  titulo: string;
  detalle?: string;
  accion?: ToastAccion;
  saliendo?: boolean;
}

/** Tiempo en pantalla de los avisos de éxito e información. Con botón (Deshacer) se da más tiempo. */
const DURACION_MS = 6000;
const DURACION_ACCION_MS = 9000;
const SALIDA_MS = 250;

/**
 * Avisos flotantes para confirmar al usuario que el sistema registró su acción.
 * Los de error NO se cierran solos: se quedan hasta que el usuario los cierra,
 * para que quien lee despacio alcance a leerlos.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private siguienteId = 1;
  readonly items = signal<ToastItem[]>([]);

  exito(titulo: string, detalle?: string, accion?: ToastAccion): void { this.mostrar('exito', titulo, detalle, accion); }
  error(titulo: string, detalle?: string): void { this.mostrar('error', titulo, detalle); }
  info(titulo: string, detalle?: string, accion?: ToastAccion): void { this.mostrar('info', titulo, detalle, accion); }

  cerrar(id: number): void {
    this.items.update(l => l.map(t => (t.id === id ? { ...t, saliendo: true } : t)));
    setTimeout(() => this.items.update(l => l.filter(t => t.id !== id)), SALIDA_MS);
  }

  ejecutar(t: ToastItem): void {
    t.accion?.fn();
    this.cerrar(t.id);
  }

  private mostrar(tipo: ToastTipo, titulo: string, detalle?: string, accion?: ToastAccion): void {
    const id = this.siguienteId++;
    // Máximo 3 avisos a la vez para no saturar la pantalla
    this.items.update(l => [...l.slice(-2), { id, tipo, titulo, detalle, accion }]);
    if (tipo !== 'error') setTimeout(() => this.cerrar(id), accion ? DURACION_ACCION_MS : DURACION_MS);
  }
}
