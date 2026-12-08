import { Component } from '@angular/core';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Delivery } from '../delivery/delivery';
import { Formsaller } from '../formsaller/formsaller';
import { statusTone } from '../../shared/ui/status';
import { FechaClaraPipe } from '../../shared/ui/fecha-clara';

interface InstallationOrder{
  folio: string;
  name: string;
  date: string;
  status: string;
}

@Component({
  imports: [FechaClaraPipe, Navbar, Footer, CommonModule, ReactiveFormsModule],
  selector: 'app-mainsaller',
  styleUrl: './mainsaller.css',
  templateUrl: './mainsaller.html',
})
export class Mainsaller {
   userName: string = 'User';
  unassignedTicketsCount: number = 1000;
  assignedTicketsCount: number = 1000;
  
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

  selectedOrder: InstallationOrder | null = null;
  editForm: FormGroup;

  goToDelivery(){
    this.router.navigate(['/seller/delivery']);
  }

  goToFormSaller(){
    this.router.navigate(['/seller/form']);
  }

  constructor(private fb: FormBuilder, private router:Router) {
    // Inicializamos el formulario reactivo aquí
    this.editForm = this.fb.group({
      ticketFolio: ['', Validators.required]
    });
  }

  ngOnInit(): void {
    this.fetchDashboardData();
  }

  fetchDashboardData(): void {
    // Simulating backend API call
    this.userName = 'X';
    this.unassignedTicketsCount = 1000;
    this.assignedTicketsCount = 1000;

    this.installationOrders = [
      { folio: 'TX-3454', name: 'Jesus', date: '10/06/2026', status: 'No Asignado' },
      { folio: 'TX-3455', name: 'Pedro', date: '10/06/2026', status: 'No Asignado' }
    ];
  }

  
  onEditOrder(order: InstallationOrder): void {
    this.selectedOrder = order;
    this.editForm.patchValue({ ticketFolio: '' }); // Limpiar campo al abrir
  }

  // Única función para ver detalles
  onViewOrderDetails(folio: string): void {
    console.log('Viewing details for order:', folio);
  }

}