import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { statusTone } from '../../shared/ui/status';
import { ToastService } from '../../shared/ui/toast/toast.service';

export interface Rol {
  idRol: number;
  nombreRol: string;
}

export interface Sucursal {
  idSucursal: number;
  nombre: string;
}

export interface Empleado {
  idEmpleado: number;
  nombre: string;
  correo: string | null;
  idSucursal: number;
  nombreSucursal: string;
  idUsuario: number | null;
  nombreUsuario: string | null;
  idRol: number | null;
  nombreRol: string | null;
  activo: boolean; // la API no lo manda: sale de en cuál lista viene
}

/** Lo que captura el formulario único; se reparte entre /empleados y /usuarios. */
export interface FormularioPersonal {
  idEmpleado: number;
  idUsuario: number | null;
  nombre: string;
  correo: string;
  idSucursal: number;
  idRol: number;
  nombreUsuario: string;
  password: string;
}

const API = '/api/v1/gestik';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule, FormsModule, Navbar, Footer],
  styleUrl: './users.css',
  templateUrl: './users.html',
})
export class Users {
  isModalOpen: boolean = false;
  isEditing: boolean = false;

  // Retroalimentación visual
  readonly tono = statusTone;
  readonly guardando = signal(false);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  // Filtros de búsqueda
  searchTerm: string = '';
  selectedRolId: number | '' = '';
  selectedSucursalId: number | '' = '';
  selectedEstado: string = '';

  currentPage: number = 1;
  pageSize: number = 10;

  readonly roles = signal<Rol[]>([]);
  readonly sucursales = signal<Sucursal[]>([]);
  readonly empleados = signal<Empleado[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);

  form: FormularioPersonal = this.formularioVacio();

  constructor() {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [roles, sucursales, activos, inactivos] = await Promise.all([
        firstValueFrom(this.http.get<Rol[]>(`${API}/roles`)),
        firstValueFrom(this.http.get<Sucursal[]>(`${API}/sucursales`)),
        firstValueFrom(this.http.get<Empleado[]>(`${API}/empleados`)),
        firstValueFrom(this.http.get<Empleado[]>(`${API}/empleados/inactivos`)),
      ]);
      this.roles.set(roles);
      this.sucursales.set(sucursales);
      this.empleados.set([
        ...activos.map(e => ({ ...e, activo: true })),
        ...inactivos.map(e => ({ ...e, activo: false })),
      ].sort((a, b) => a.idEmpleado - b.idEmpleado));
      this.currentPage = Math.min(this.currentPage, this.totalPages);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  get countActivos(): number {
    return this.empleados().filter(e => e.activo).length;
  }

  openCreateModal(): void {
    this.isEditing = false;
    this.form = this.formularioVacio();
    this.isModalOpen = true;
  }

  openEditModal(e: Empleado): void {
    this.isEditing = true;
    this.form = {
      idEmpleado: e.idEmpleado,
      idUsuario: e.idUsuario,
      nombre: e.nombre,
      correo: e.correo ?? '',
      idSucursal: e.idSucursal,
      idRol: e.idRol ?? this.roles()[0]?.idRol ?? 0,
      nombreUsuario: e.nombreUsuario ?? '',
      password: '',
    };
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.isEditing = false;
    this.form = this.formularioVacio(); // RN-03-04: la contraseña no se queda en memoria
  }

  onFilterChange(): void {
    this.resetPagination();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.resetPagination();
  }

  clearAllFilters(): void {
    this.searchTerm = '';
    this.selectedRolId = '';
    this.selectedSucursalId = '';
    this.selectedEstado = '';
    this.resetPagination();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchTerm.trim() ||
      this.selectedRolId !== '' ||
      this.selectedSucursalId !== '' ||
      this.selectedEstado !== ''
    );
  }

  get filteredEmployees(): Empleado[] {
    const term = this.searchTerm.trim().toLowerCase();

    return this.empleados().filter(item => {
      const matchesSearch = !term ||
        item.nombre.toLowerCase().includes(term) ||
        (item.nombreUsuario ?? '').toLowerCase().includes(term) ||
        (item.correo ?? '').toLowerCase().includes(term) ||
        item.nombreSucursal.toLowerCase().includes(term) ||
        item.idEmpleado.toString().includes(term) ||
        (item.nombreRol ?? '').toLowerCase().includes(term);

      const matchesRol = this.selectedRolId === '' || item.idRol === this.selectedRolId;
      const matchesSucursal = this.selectedSucursalId === '' || item.idSucursal === this.selectedSucursalId;
      const matchesEstado = !this.selectedEstado || String(item.activo) === this.selectedEstado;

      return matchesSearch && matchesRol && matchesSucursal && matchesEstado;
    });
  }

  get paginatedEmployees(): Empleado[] {
    const startIndex = (this.currentPage - 1) * this.pageSize;
    return this.filteredEmployees.slice(startIndex, startIndex + this.pageSize);
  }

  get totalPages(): number {
    return Math.ceil(this.filteredEmployees.length / this.pageSize) || 1;
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
    }
  }

  private resetPagination(): void {
    this.currentPage = 1;
  }

  private formularioVacio(): FormularioPersonal {
    return {
      idEmpleado: 0,
      idUsuario: null,
      nombre: '',
      correo: '',
      idSucursal: this.sucursales()[0]?.idSucursal ?? 0,
      idRol: this.roles()[0]?.idRol ?? 0,
      nombreUsuario: '',
      password: '',
    };
  }

  goToMain() {
    this.router.navigate(['/admin/main']);
  }
}
