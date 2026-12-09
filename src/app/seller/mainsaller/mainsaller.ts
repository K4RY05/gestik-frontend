import { Component } from '@angular/core';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { statusTone } from '../../shared/ui/status';
import { FechaClaraPipe } from '../../shared/ui/fecha-clara';
import { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf';

interface InstallationOrder{
  folio: string;
  name: string;
  date: string;
  status: string;
}

@Component({
  imports: [FechaClaraPipe, Navbar, Footer, CommonModule, FormSellerPdf],
  selector: 'app-mainsaller',
  styleUrl: './mainsaller.css',
  templateUrl: './mainsaller.html',
})
export class Mainsaller {
  userName: string = 'User';

  installationOrders: InstallationOrder[] = [];
  readonly tono = statusTone;

  // Paginación de la tabla: 10 folios por página
  readonly pageSize = 10;
  currentPage = 1;

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.installationOrders.length / this.pageSize));
  }

  get paginatedOrders(): InstallationOrder[] {
    const inicio = (this.currentPage - 1) * this.pageSize;
    return this.installationOrders.slice(inicio, inicio + this.pageSize);
  }

  get rangoInicio(): number {
    return this.installationOrders.length ? (this.currentPage - 1) * this.pageSize + 1 : 0;
  }

  get rangoFin(): number {
    return Math.min(this.currentPage * this.pageSize, this.installationOrders.length);
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) this.currentPage = page;
  }

  /** Datos del folio que se muestra en el visor de PDF; null = cerrado. */
  datosPdf: any = null;
  empleados: { id: number; nombre: string }[] = [];

  /** Total de folios de servicio en la lista. */
  get foliosServicioCount(): number {
    return this.installationOrders.length;
  }

  /** Folios que todavía no tienen instalador asignado. */
  get pendientesAsignarCount(): number {
    return this.installationOrders.filter(o => o.status.toLowerCase() === 'no asignado').length;
  }

  goToDelivery(){
    this.router.navigate(['/seller/delivery']);
  }

  goToFormSaller(){
    this.router.navigate(['/seller/form']);
  }

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.fetchDashboardData();
  }

  fetchDashboardData(): void {
    // Simulating backend API call
    this.userName = 'X';
    this.empleados = [{ id: 1, nombre: 'Carlos Ruiz' }];

    this.installationOrders = [
      { folio: 'TX-3454', name: 'Jesus', date: '10/06/2026', status: 'No Asignado' },
      { folio: 'TX-3455', name: 'Pedro', date: '10/06/2026', status: 'No Asignado' }
    ];
  }

    /** Abre la orden de servicio del folio en el visor de PDF (solo lectura). */
  onViewOrderDetails(folio: string): void {
    // Cuando haya backend: this.ordersService.getByFolio(folio).subscribe(d => this.datosPdf = d);
    const order = this.installationOrders.find(o => o.folio === folio);
    this.datosPdf = {
      folio,
      fecha: new Date(),
      fechaInstalacion: new Date(),
      horaInstalacion: '',
      referencias: '',
      observaciones: '',
      nombre: order?.name ?? '',
      empresa: '',
      telefono: '',
      direccion: '',
      colonia: '',
      ciudad: '',
      cp: '',
      instaladores: [],
      datosServicio: [],
      materiales: [],
      soportes: [],
      ivaServicio: 16,
      ivaMaterial: 16,
      disponibilidad: '',
      formaPago: '',
      estatus: order?.status ?? '',
      totales: { subtotal: 0, iva: 0, total: 0, anticipo: 0, saldo: 0 },
    };
  }

}