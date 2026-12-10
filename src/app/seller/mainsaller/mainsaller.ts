import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { statusTone } from '../../shared/ui/status';
import { FechaClaraPipe } from '../../shared/ui/fecha-clara';
import { Sesion } from '../../auth/sesion';
import { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf';
import { DeliveryPdf, SucursalPdf } from '../../shared/pdf-templates/delivery-pdf/delivery-pdf';
import { OrdenServicio, ordenAPdf } from '../../shared/pdf-templates/form-seller-pdf/orden-pdf';
import { EntregaApi, entregaAPdf } from '../../shared/pdf-templates/delivery-pdf/entrega-pdf';
import type { Cliente, Direccion } from '../cliente-direccion';

const API = '/api/v1/gestik';
type Pestana = 'ordenes' | 'entregas';

const TIPOS: Record<string, string> = { Sucursal: 'En sucursal', Domicilio: 'A domicilio', Envio: 'Envío' };

/** Lo más reciente primero: por fecha y, en el mismo día, por id. */
function recientes<T>(lista: T[], fecha: (x: T) => string, id: (x: T) => number): T[] {
  return [...lista].sort((a, b) => fecha(b).localeCompare(fecha(a)) || id(b) - id(a));
}

@Component({
  imports: [FechaClaraPipe, Navbar, Footer, CommonModule, FormSellerPdf, DeliveryPdf],
  selector: 'app-mainsaller',
  styleUrl: './mainsaller.css',
  templateUrl: './mainsaller.html',
})
export class Mainsaller implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sesion = inject(Sesion);

  readonly tono = statusTone;
  readonly userName = this.sesion.usuario()?.nombreUsuario ?? '';

  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly ordenes = signal<OrdenServicio[]>([]);
  readonly entregas = signal<EntregaApi[]>([]);
  readonly pestana = signal<Pestana>('ordenes');

  readonly sinTecnico = computed(() => this.ordenes().filter(o => !o.tecnicos.length).length);

  // Paginación: 10 folios por página, por pestaña
  readonly pageSize = 10;
  currentPage = 1;

  // Vista del PDF
  datosOrdenPdf: any = null;
  datosEntregaPdf: any = null;
  empleadosPdf: { id: number; nombre: string }[] = [];
  sucursalesPdf: SucursalPdf[] = [];
  /** Folio cuyo PDF se está preparando (deshabilita su botón). */
  readonly abriendo = signal<string | null>(null);

  ngOnInit(): void {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(false);
    try {
      const [ordenes, entregas] = await Promise.all([
        firstValueFrom(this.http.get<OrdenServicio[]>(`${API}/ordenes-servicio`)),
        firstValueFrom(this.http.get<EntregaApi[]>(`${API}/entregas`)),
      ]);
      this.ordenes.set(recientes(ordenes, o => o.fechaCreacion, o => o.idOrden));
      this.entregas.set(recientes(entregas, e => e.fecha, e => e.idEntrega));
      this.currentPage = Math.min(this.currentPage, this.totalPages);
    } catch {
      this.error.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  cambiarPestana(p: Pestana): void {
    this.pestana.set(p);
    this.currentPage = 1;
  }

  // ---------- Paginación ----------
  private get total(): number {
    return this.pestana() === 'ordenes' ? this.ordenes().length : this.entregas().length;
  }
  get totalPages(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  get rangoInicio(): number { return this.total ? (this.currentPage - 1) * this.pageSize + 1 : 0; }
  get rangoFin(): number { return Math.min(this.currentPage * this.pageSize, this.total); }
  private pagina<T>(lista: T[]): T[] {
    const inicio = (this.currentPage - 1) * this.pageSize;
    return lista.slice(inicio, inicio + this.pageSize);
  }
  get ordenesPagina(): OrdenServicio[] { return this.pagina(this.ordenes()); }
  get entregasPagina(): EntregaApi[] { return this.pagina(this.entregas()); }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) this.currentPage = page;
  }

  // ---------- Textos ----------
  tecnicosTxt(o: OrdenServicio): string {
    return o.tecnicos.map(t => t.nombre).join(', ') || 'Sin técnico';
  }
  tipoTxt(t: string): string { return TIPOS[t] ?? t; }

  // ---------- PDF ----------
  /** Teléfono, empresa y dirección completa no vienen en la orden ni en la entrega: se piden al abrir. */
  private async clienteYDireccion(idCliente: number, idDireccion: number | null) {
    const [cliente, direccion] = await Promise.all([
      firstValueFrom(this.http.get<Cliente>(`${API}/clientes/${idCliente}`)),
      idDireccion == null ? Promise.resolve(null)
        : firstValueFrom(this.http.get<Direccion>(`${API}/clientes/${idCliente}/direcciones/${idDireccion}`)),
    ]);
    return { cliente, direccion };
  }

  async verPdfOrden(o: OrdenServicio): Promise<void> {
    if (this.abriendo()) return;
    this.abriendo.set(o.folio);
    try {
      const { cliente, direccion } = await this.clienteYDireccion(o.idCliente, o.idDireccion);
      this.datosOrdenPdf = ordenAPdf(o, cliente, direccion);
    } catch {
      // El interceptor ya avisó
    } finally {
      this.abriendo.set(null);
    }
  }

  async verPdfEntrega(e: EntregaApi): Promise<void> {
    if (this.abriendo()) return;
    this.abriendo.set(e.folio);
    try {
      const [{ cliente, direccion }, sucursales] = await Promise.all([
        this.clienteYDireccion(e.idCliente, e.idDireccion),
        this.sucursalesPdf.length ? Promise.resolve(this.sucursalesPdf)
          : firstValueFrom(this.http.get<SucursalPdf[]>(`${API}/sucursales`)),
      ]);
      this.sucursalesPdf = sucursales;
      this.empleadosPdf = [{ id: e.idVendedor, nombre: e.nombreVendedor }];
      this.datosEntregaPdf = entregaAPdf(e, cliente, direccion);
    } catch {
      // El interceptor ya avisó
    } finally {
      this.abriendo.set(null);
    }
  }

  goToDelivery(): void { this.router.navigate(['/seller/delivery']); }
  goToFormSaller(): void { this.router.navigate(['/seller/form']); }
}
