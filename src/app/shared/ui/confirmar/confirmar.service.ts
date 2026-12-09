import { Injectable, signal } from '@angular/core';

export interface Pregunta {
  titulo: string;
  detalle?: string;
  si: string;
  no: string;
  /** true pinta el botón de "sí" en rojo (acciones que borran o pierden algo). */
  peligro?: boolean;
}

interface PreguntaAbierta extends Pregunta {
  responder: (r: boolean) => void;
}

/** Ventana de confirmación del sistema. Devuelve true si el usuario eligió "sí". */
@Injectable({ providedIn: 'root' })
export class ConfirmarService {
  readonly actual = signal<PreguntaAbierta | null>(null);

  preguntar(p: Pregunta): Promise<boolean> {
    this.actual()?.responder(false);
    return new Promise(resolve => {
      this.actual.set({
        ...p,
        responder: r => { this.actual.set(null); resolve(r); },
      });
    });
  }
}
