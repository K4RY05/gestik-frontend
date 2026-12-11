import { Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, inject, signal, viewChild } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { fechaClara } from '../ui/fecha-clara';

/** `CambioDTO` de la API: valores ya legibles; las listas, un renglón por elemento. */
export interface Cambio { campo: string; antes: string | null; despues: string | null; }
/** `HistorialDTO` de la API (spec 16 del backend). */
export interface Historial {
  idHistorial: number; fecha: string; accion: string;
  nombreUsuario: string; nombreEmpleado: string | null; cambios: Cambio[];
}

const API = '/api/v1/gestik';

/** RN-07-02: la API da la hora de México sin zona; se muestra tal cual, sin `new Date()`. */
export function fechaHora(fecha: string): string {
  return `${fechaClara(fecha)} · ${fecha.slice(11, 16)}`;
}

/** Diálogo de solo lectura con el historial de una orden o una entrega (spec 07). */
@Component({
  selector: 'app-historial',
  templateUrl: './historial.html',
  styleUrl: './historial.css',
})
export class HistorialFolio implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  /** Botón que abrió el diálogo: recibe el foco al cerrar (RF-07-07). */
  private readonly origen = document.activeElement as HTMLElement | null;
  private readonly btnCerrar = viewChild<ElementRef<HTMLButtonElement>>('btnCerrar');

  @Input({ required: true }) ruta!: 'ordenes-servicio' | 'entregas';
  @Input({ required: true }) id!: number;
  @Input({ required: true }) folio!: string;
  @Output() cerrar = new EventEmitter<void>();

  readonly entradas = signal<Historial[] | null>(null);
  readonly estado = signal<'cargando' | 'listo' | 'noEncontrado' | 'error'>('cargando');
  readonly fechaHora = fechaHora;

  ngOnInit(): void {
    this.cargar();
    setTimeout(() => this.btnCerrar()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    this.origen?.focus();
  }

  async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      this.entradas.set(await firstValueFrom(this.http.get<Historial[]>(`${API}/${this.ruta}/${this.id}/historial`)));
      this.estado.set('listo');
    } catch (e) {
      // El interceptor ya avisó; aquí solo se decide qué mostrar
      this.estado.set(e instanceof HttpErrorResponse && e.status === 404 ? 'noEncontrado' : 'error');
    }
  }
}
