import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf';
import { OrdenServicio, ordenAPdf } from '../../shared/pdf-templates/form-seller-pdf/orden-pdf';
import { statusTone } from '../../shared/ui/status';
import { FechaClaraPipe } from '../../shared/ui/fecha-clara';
import { HistorialFolio } from '../../shared/historial/historial';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { Sesion } from '../../auth/sesion';
import { leerClienteYDireccion } from '../../seller/cliente-direccion';

const API = '/api/v1/gestik';
const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'application/pdf'];
const MAX_BYTES = 5 * 1024 * 1024;

interface Empleado { idEmpleado: number; nombre: string; idUsuario: number | null; }
export interface Archivo {
  idArchivo: number; nombreOriginal: string; tipoMime: string; tamanoBytes: number;
  fechaSubida: string; idEmpleado: number | null; nombreEmpleado: string | null;
}
export type EstadoFecha = 'Hoy' | 'Próxima' | 'Pasada';

/** Estado derivado de la fecha (S2): «Pasada» no significa realizada, la API no lo registra. */
export function estadoPorFecha(fecha: string, hoy: string): EstadoFecha {
  return fecha === hoy ? 'Hoy' : fecha > hoy ? 'Próxima' : 'Pasada';
}

/** Colonia y ciudad del texto que arma la API: "calle, Col. colonia, ciudad, C.P. 00000". */
export function coloniaYCiudad(direccion: string): string {
  const m = /, Col\. (.+), (.+), C\.P\. \d{5}$/.exec(direccion ?? '');
  return m ? `${m[1]}, ${m[2]}` : direccion ?? '';
}

/** Archivo admitido por la API (tipo y tamaño); null si se puede subir. */
export function problemaArchivo(f: File): string | null {
  if (!TIPOS_PERMITIDOS.includes(f.type)) return 'Solo se aceptan fotos JPEG o PNG y archivos PDF.';
  if (f.size > MAX_BYTES) return 'El archivo pesa más de 5 MB. Elige uno más ligero.';
  if (f.size === 0) return 'El archivo está vacío.';
  return null;
}

function fechaISO(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

@Component({
  imports: [FechaClaraPipe, HistorialFolio, CommonModule, Navbar, Footer, FormSellerPdf],
  selector: 'app-maininstaler',
  styleUrl: './maininstaler.css',
  templateUrl: './maininstaler.html',
})
export class Maininstaler implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  private readonly toast = inject(ToastService);

  readonly tono = statusTone;
  readonly userName = this.sesion.usuario()?.nombreUsuario ?? '';
  readonly esAdmin = this.sesion.usuario()?.nombreRol === 'Administrador';
  readonly hoy = fechaISO();

  readonly cargando = signal(true);
  readonly error = signal(false);
  /** El usuario no tiene empleado: no puede tener órdenes asignadas. */
  readonly sinEmpleado = signal(false);
  private miEmpleado: Empleado | null = null;
  readonly ordenes = signal<OrdenServicio[]>([]);
  /** Comprobantes por orden; undefined mientras se consultan o si falló la consulta. */
  readonly archivos = signal<Record<number, Archivo[] | undefined>>({});

  readonly sinComprobante = computed(() => this.ordenes().filter(o => this.archivos()[o.idOrden]?.length === 0).length);

  // Paginación: 10 folios por página
  readonly pageSize = 10;
  currentPage = 1;

  datosPdf: any = null;
  readonly abriendo = signal<string | null>(null);

  /** Folio cuyo historial está abierto (spec 07). */
  readonly historialDe = signal<{ ruta: 'ordenes-servicio' | 'entregas'; id: number; folio: string } | null>(null);

  ngOnInit(): void {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(false);
    try {
      const [ordenes, empleados] = await Promise.all([
        firstValueFrom(this.http.get<OrdenServicio[]>(`${API}/ordenes-servicio`)),
        firstValueFrom(this.http.get<Empleado[]>(`${API}/empleados`)),
      ]);
      const idUsuario = this.sesion.usuario()?.idUsuario;
      this.miEmpleado = empleados.find(e => idUsuario != null && e.idUsuario === idUsuario) ?? null;
      this.sinEmpleado.set(!this.esAdmin && !this.miEmpleado);

      const mias = this.esAdmin ? ordenes
        : ordenes.filter(o => o.tecnicos.some(t => t.idEmpleado === this.miEmpleado?.idEmpleado));
      this.ordenes.set(this.ordenar(mias));
      this.currentPage = Math.min(this.currentPage, this.totalPages);
    } catch {
      this.error.set(true);
    } finally {
      this.cargando.set(false);
    }
    // shortcut: una petición de archivos por orden (S6 de la spec 05); si crecen, pedir el dato a la API
    await Promise.all(this.ordenes().map(o => this.cargarArchivos(o.idOrden)));
  }

  /** Hoy y las próximas primero (la más cercana arriba); las pasadas al final, la más reciente primero. */
  private ordenar(lista: OrdenServicio[]): OrdenServicio[] {
    const clave = (o: OrdenServicio) => `${o.fechaInstalacion} ${o.horaInstalacion}`;
    const futuras = lista.filter(o => o.fechaInstalacion >= this.hoy).sort((a, b) => clave(a).localeCompare(clave(b)));
    const pasadas = lista.filter(o => o.fechaInstalacion < this.hoy).sort((a, b) => clave(b).localeCompare(clave(a)));
    return [...futuras, ...pasadas];
  }

  private async cargarArchivos(idOrden: number): Promise<void> {
    try {
      const lista = await firstValueFrom(this.http.get<Archivo[]>(`${API}/ordenes-servicio/${idOrden}/archivos`));
      this.archivos.update(a => ({ ...a, [idOrden]: lista }));
    } catch {
      this.archivos.update(a => ({ ...a, [idOrden]: undefined }));
    }
  }

  // ---------- Textos ----------
  estado(o: OrdenServicio): EstadoFecha { return estadoPorFecha(o.fechaInstalacion, this.hoy); }
  zona(o: OrdenServicio): string { return coloniaYCiudad(o.direccion); }
  comprobanteTxt(o: OrdenServicio): string {
    const lista = this.archivos()[o.idOrden];
    return lista === undefined ? 'Consultando…' : lista.length ? 'Con comprobante' : 'Sin comprobante';
  }

  // ---------- Paginación ----------
  get totalPages(): number { return Math.max(1, Math.ceil(this.ordenes().length / this.pageSize)); }
  get rangoInicio(): number { return this.ordenes().length ? (this.currentPage - 1) * this.pageSize + 1 : 0; }
  get rangoFin(): number { return Math.min(this.currentPage * this.pageSize, this.ordenes().length); }
  get ordenesPagina(): OrdenServicio[] {
    const inicio = (this.currentPage - 1) * this.pageSize;
    return this.ordenes().slice(inicio, inicio + this.pageSize);
  }
  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) this.currentPage = page;
  }

  // ---------- Hoja de servicio ----------
  async verHoja(o: OrdenServicio): Promise<void> {
    if (this.abriendo()) return;
    this.abriendo.set(o.folio);
    try {
      const { cliente, direccion } = await leerClienteYDireccion(this.http, o.idCliente, o.idDireccion);
      this.datosPdf = ordenAPdf(o, cliente, direccion);
    } catch {
      // El interceptor ya avisó
    } finally {
      this.abriendo.set(null);
    }
  }

  // ---------- Comprobantes ----------
  readonly ordenComprobantes = signal<OrdenServicio | null>(null);
  readonly elegido = signal<File | null>(null);
  readonly problema = signal<string | null>(null);
  readonly subiendo = signal(false);

  abrirComprobantes(o: OrdenServicio): void {
    this.ordenComprobantes.set(o);
    this.elegido.set(null);
    this.problema.set(null);
    if (this.archivos()[o.idOrden] === undefined) this.cargarArchivos(o.idOrden);
  }

  cerrarComprobantes(): void {
    if (!this.subiendo()) this.ordenComprobantes.set(null);
  }

  /** Se revisa tipo y tamaño antes de enviar: un archivo no admitido nunca sale del navegador. */
  alElegirArchivo(ev: Event): void {
    const f = (ev.target as HTMLInputElement).files?.[0] ?? null;
    const p = f ? problemaArchivo(f) : null;
    this.problema.set(p);
    this.elegido.set(p ? null : f);
  }

  /** @param selector el input de archivo, para vaciarlo tras subir */
  async subir(selector?: HTMLInputElement): Promise<void> {
    const o = this.ordenComprobantes();
    const f = this.elegido();
    if (!o || !f || this.subiendo()) return;
    const datos = new FormData();
    datos.append('archivo', f);
    if (this.miEmpleado) datos.append('idEmpleado', String(this.miEmpleado.idEmpleado));

    this.subiendo.set(true);
    try {
      await firstValueFrom(this.http.post(`${API}/ordenes-servicio/${o.idOrden}/archivos`, datos));
      this.toast.exito('Comprobante subido', `Quedó ligado al folio ${o.folio}.`);
      this.elegido.set(null);
      if (selector) selector.value = '';
      await this.cargarArchivos(o.idOrden);
    } catch {
      // El interceptor ya avisó (409: ya estaba adjunto; 413: pesa demasiado)
    } finally {
      this.subiendo.set(false);
    }
  }

  /** Abre el comprobante en otra pestaña; los bytes llegan con la sesión, por eso no basta un enlace. */
  async abrirArchivo(a: Archivo): Promise<void> {
    try {
      const blob = await firstValueFrom(this.http.get(`${API}/archivos/${a.idArchivo}`, { responseType: 'blob' }));
      const url = URL.createObjectURL(blob);
      if (!window.open(url, '_blank')) {
        this.toast.error('No se pudo abrir el comprobante', 'Permite las ventanas emergentes para este sitio.');
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      // El interceptor ya avisó
    }
  }

  tamano(bytes: number): string {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
}
