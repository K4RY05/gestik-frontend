import { Injectable, signal } from '@angular/core';

export type ToastTipo = 'exito' | 'error' | 'info';

export interface ToastItem {
  id: number;
  tipo: ToastTipo;
  titulo: string;
  detalle?: string;
  saliendo?: boolean;
}

const DURACION_MS = 4500;
const SALIDA_MS = 250;

/** Avisos flotantes para confirmar al usuario que el sistema registró su acción. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private siguienteId = 1;
  readonly items = signal<ToastItem[]>([]);

  exito(titulo: string, detalle?: string): void { this.mostrar('exito', titulo, detalle); }
  error(titulo: string, detalle?: string): void { this.mostrar('error', titulo, detalle); }
  info(titulo: string, detalle?: string): void { this.mostrar('info', titulo, detalle); }

  cerrar(id: number): void {
    this.items.update(l => l.map(t => (t.id === id ? { ...t, saliendo: true } : t)));
    setTimeout(() => this.items.update(l => l.filter(t => t.id !== id)), SALIDA_MS);
  }

  private mostrar(tipo: ToastTipo, titulo: string, detalle?: string): void {
    const id = this.siguienteId++;
    // Máximo 3 avisos a la vez para no saturar la pantalla
    this.items.update(l => [...l.slice(-2), { id, tipo, titulo, detalle }]);
    setTimeout(() => this.cerrar(id), DURACION_MS);
  }
}
