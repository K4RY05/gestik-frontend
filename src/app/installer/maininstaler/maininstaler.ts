import { Component, OnInit, inject, signal } from '@angular/core';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf'; // ajusta la ruta
import { statusTone } from '../../shared/ui/status';
import { FechaClaraPipe } from '../../shared/ui/fecha-clara';
import { Dialogo } from '../../shared/ui/dialogo';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { esperarRespuesta } from '../../shared/ui/espera';

interface InstallationOrder {
  folio: string;
  colony: string;
  date: string;
  status: string;
}

@Component({
  imports: [FechaClaraPipe, CommonModule, Navbar, Footer, ReactiveFormsModule, FormSellerPdf, Dialogo],
  selector: 'app-maininstaler',
  styleUrl: './maininstaler.css',
  templateUrl: './maininstaler.html',
})
export class Maininstaler implements OnInit {
  userName: string = 'User';

  /** Folios que todavía no tienen ticket de caja capturado. */
  get sinTicketCount(): number {
    return this.installationOrders.filter(o => o.status.toLowerCase() === 'sin ticket').length;
  }

  /** Folios asignados a esta sucursal. */
  get asignadosCount(): number {
    return this.installationOrders.length;
  }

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
  private readonly toast = inject(ToastService);

  /** true mientras se guarda el ticket: muestra "Guardando…" en el botón. */
  readonly guardando = signal(false);

  isModalOpen: boolean = false;
  selectedOrder: InstallationOrder | null = null;
  editForm: FormGroup;

  // ---- Visualizador de PDF ----
  datosPdf: any = null;
  empleados: { id: number; nombre: string }[] = [];

  constructor(private fb: FormBuilder) {
    this.editForm = this.fb.group({
      ticketFolio: ['', Validators.required],
    });
  }

  ngOnInit(): void {
    this.fetchDashboardData();
  }

  fetchDashboardData(): void {
    // Simulating backend API call
    this.userName = 'X';

    this.empleados = [
      { id: 1, nombre: 'Carlos Ruiz' },
    ];

    this.installationOrders = [
      { folio: 'PL-3454', colony: 'Moderna', date: '10/06/2026', status: 'Sin ticket' },
      { folio: 'TX-3454', colony: 'Pedregal', date: '10/06/2026', status: 'Sin ticket' },
    ];
  }

  onEditOrder(order: InstallationOrder): void {
    this.selectedOrder = order;
    this.editForm.patchValue({ ticketFolio: '' });
    this.isModalOpen = true;
  }

  onCloseModal(): void {
    if (this.guardando()) return;
    this.isModalOpen = false;
    this.selectedOrder = null;
  }

  /** El aviso de error aparece solo después de que el usuario tocó el campo. */
  get ticketInvalido(): boolean {
    const c = this.editForm.get('ticketFolio');
    return !!c && c.invalid && c.touched;
  }

  async onSaveTicket(): Promise<void> {
    // Si falta el número, se marca el campo y se explica qué escribir
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      document.getElementById('ticketFolio')?.focus();
      return;
    }
    if (this.selectedOrder && !this.guardando()) {
      const folio = this.selectedOrder.folio;
      const ticket = this.editForm.value.ticketFolio;
      this.guardando.set(true);
      console.log(`Guardando ticket para el folio ${folio}:`, ticket);
      await esperarRespuesta();
      this.guardando.set(false);
      this.onCloseModal();
      this.toast.exito('Ticket guardado', `El folio ${folio} quedó ligado al ticket ${ticket}.`);
    }
  }

  // Abre el visualizador del PDF
  onViewOrderDetails(folio: string): void {
    // Cuando tengas backend: this.ordersService.getByFolio(folio).subscribe(d => this.datosPdf = d);
    // Por ahora, datos de ejemplo con la estructura que espera el componente:
    const order = this.installationOrders.find(o => o.folio === folio);

    this.datosPdf = {
      folio,
      fecha: new Date(),
      fechaInstalacion: new Date(),
      horaInstalacion: '16:30',
      referencias: '',
      observaciones: '',
      nombre: '',
      empresa: '',
      telefono: '',
      direccion: '',
      colonia: order?.colony ?? '',
      ciudad: '',
      cp: '',
      instaladores: [1],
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