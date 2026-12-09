import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { Router } from '@angular/router';
import { statusTone } from '../../shared/ui/status';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { esperarRespuesta } from '../../shared/ui/espera';
import { Dialogo } from '../../shared/ui/dialogo';

export interface Rol {
  id_rol: number;
  nombre_rol: string;
  activo_rol: boolean;
}

export interface EmpleadoUsuario {
  id_empleado: number;
  nombre: string;
  sucursal: string;
  activo_empleado: boolean;
  id_usuario: number;
  nombre_usuario: string;
  password?: string;
  id_rol: number;
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule, FormsModule, Navbar, Footer, Dialogo],
  styleUrl: './users.css',
  templateUrl: './users.html',
})
export class Users {
  isModalOpen: boolean = false;
  isEditing: boolean = false;
  isDeleteModalOpen: boolean = false;

  employeeToDelete: EmpleadoUsuario | null = null;

  // Retroalimentación visual
  readonly tono = statusTone;
  readonly guardando = signal(false);
  readonly eliminando = signal(false);
  private readonly toast = inject(ToastService);

  // Las dos únicas sucursales disponibles en el sistema
  sucursalesDisponibles: string[] = [
    'Sucursal Central',
    'Sucursal Norte'
  ];

  // Filtros de búsqueda
  searchTerm: string = '';
  selectedRolId: number | '' = '';
  selectedSucursal: string = '';
  selectedEstado: string = '';

  currentPage: number = 1;
  pageSize: number = 10;

  roles: Rol[] = [
    { id_rol: 1, nombre_rol: 'Administrador', activo_rol: true },
    { id_rol: 2, nombre_rol: 'Técnico Instalador', activo_rol: true },
    { id_rol: 3, nombre_rol: 'Vendedor / Mostrador', activo_rol: true }
  ];

  empleadosList: EmpleadoUsuario[] = [
    {
      id_empleado: 1,
      nombre: 'Carlos Mendoza Ruiz',
      sucursal: 'Sucursal Central',
      activo_empleado: true,
      id_usuario: 101,
      nombre_usuario: 'cmendoza',
      id_rol: 1
    },
    {
      id_empleado: 2,
      nombre: 'Alejandro Morales Torres',
      sucursal: 'Sucursal Norte',
      activo_empleado: true,
      id_usuario: 102,
      nombre_usuario: 'amorales',
      id_rol: 2
    },
    {
      id_empleado: 3,
      nombre: 'Beatriz Vázquez Lara',
      sucursal: 'Sucursal Central',
      activo_empleado: true,
      id_usuario: 103,
      nombre_usuario: 'bvazquez',
      id_rol: 3
    },
    {
      id_empleado: 4,
      nombre: 'David Herrera Gómez',
      sucursal: 'Sucursal Norte',
      activo_empleado: false,
      id_usuario: 104,
      nombre_usuario: 'dherrera',
      id_rol: 2
    }
  ];

  currentEmployee: EmpleadoUsuario = this.getEmptyEmployee();

  get countActivos(): number {
    return this.empleadosList.filter(e => e.activo_empleado).length;
  }

  openCreateModal(): void {
    this.isEditing = false;
    this.currentEmployee = this.getEmptyEmployee();
    this.isModalOpen = true;
  }

  openEditModal(empleado: EmpleadoUsuario): void {
    this.isEditing = true;
    this.currentEmployee = { ...empleado, password: '' };
    this.isModalOpen = true;
  }

  closeModal(): void {
    if (this.guardando()) return;
    this.isModalOpen = false;
    this.isEditing = false;
    this.currentEmployee = this.getEmptyEmployee();
  }

  async saveEmployee(form: NgForm): Promise<void> {
    if (this.guardando()) return;

    // Si falta algo, se marcan los campos en rojo y el cursor va al primero que falta
    const nombreVacio = !this.currentEmployee.nombre.trim();
    const usuarioVacio = !this.currentEmployee.nombre_usuario.trim();
    if (form.invalid || nombreVacio || usuarioVacio) {
      form.control.markAllAsTouched();
      const primero = document.querySelector<HTMLElement>('.modal-form .ng-invalid:not(form)');
      primero?.focus();
      return;
    }

    this.guardando.set(true);
    await esperarRespuesta();
    this.guardando.set(false);
    const editando = this.isEditing;
    const nombre = this.currentEmployee.nombre.trim();

    if (this.isEditing) {
      const index = this.empleadosList.findIndex(e => e.id_empleado === this.currentEmployee.id_empleado);
      if (index !== -1) {
        this.empleadosList[index] = {
          ...this.currentEmployee,
          nombre: this.currentEmployee.nombre.trim(),
          nombre_usuario: this.currentEmployee.nombre_usuario.trim().toLowerCase()
        };
      }
    } else {
      const nextIdEmp = this.empleadosList.length > 0
        ? Math.max(...this.empleadosList.map(e => e.id_empleado)) + 1
        : 1;
      const nextIdUser = this.empleadosList.length > 0
        ? Math.max(...this.empleadosList.map(e => e.id_usuario)) + 1
        : 101;

      this.empleadosList.unshift({
        ...this.currentEmployee,
        id_empleado: nextIdEmp,
        id_usuario: nextIdUser,
        nombre: this.currentEmployee.nombre.trim(),
        nombre_usuario: this.currentEmployee.nombre_usuario.trim().toLowerCase()
      });
    }

    this.closeModal();
    this.resetPagination();
    this.toast.exito(
      editando ? 'Cambios guardados' : 'Trabajador registrado',
      editando ? `Se actualizaron los datos de ${nombre}.` : `${nombre} ya aparece en el listado.`
    );
  }

  openDeleteModal(empleado: EmpleadoUsuario): void {
    this.employeeToDelete = empleado;
    this.isDeleteModalOpen = true;
  }

  closeDeleteModal(): void {
    if (this.eliminando()) return;
    this.employeeToDelete = null;
    this.isDeleteModalOpen = false;
  }

  async confirmDelete(): Promise<void> {
    if (this.eliminando()) return;
    const nombre = this.employeeToDelete?.nombre;
    this.eliminando.set(true);
    await esperarRespuesta();
    this.eliminando.set(false);
    if (this.employeeToDelete) {
      this.empleadosList = this.empleadosList.filter(e => e.id_empleado !== this.employeeToDelete!.id_empleado);
    }
    this.closeDeleteModal();
    if (this.currentPage > this.totalPages) {
      this.currentPage = Math.max(1, this.totalPages);
    }
    if (nombre) this.toast.exito('Usuario eliminado', `${nombre} ya no tiene acceso al sistema.`);
  }

  toggleEstado(empleado: EmpleadoUsuario): void {
    empleado.activo_empleado = !empleado.activo_empleado;
    this.toast.info(
      empleado.activo_empleado ? 'Cuenta activada' : 'Cuenta desactivada',
      empleado.activo_empleado ? `${empleado.nombre} ya puede entrar al sistema.` : `${empleado.nombre} ya no podrá entrar hasta que la actives.`,
      { texto: 'Deshacer', fn: () => { empleado.activo_empleado = !empleado.activo_empleado; } }
    );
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
    this.selectedSucursal = '';
    this.selectedEstado = '';
    this.resetPagination();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchTerm.trim() ||
      this.selectedRolId !== '' ||
      this.selectedSucursal !== '' ||
      this.selectedEstado !== ''
    );
  }

  getRolNombre(id_rol: number): string {
    const rol = this.roles.find(r => r.id_rol === id_rol);
    return rol ? rol.nombre_rol : 'Sin rol';
  }

  get filteredEmployees(): EmpleadoUsuario[] {
    const term = this.searchTerm.trim().toLowerCase();

    return this.empleadosList.filter(item => {
      const rolNombre = this.getRolNombre(item.id_rol).toLowerCase();

      const matchesSearch = !term ||
        item.nombre.toLowerCase().includes(term) ||
        item.nombre_usuario.toLowerCase().includes(term) ||
        item.sucursal.toLowerCase().includes(term) ||
        item.id_empleado.toString().includes(term) ||
        rolNombre.includes(term);

      const matchesRol = this.selectedRolId === '' || item.id_rol === Number(this.selectedRolId);

      const matchesSucursal = this.selectedSucursal === '' || item.sucursal === this.selectedSucursal;

      let matchesEstado = true;
      if (this.selectedEstado === 'true') {
        matchesEstado = item.activo_empleado === true;
      } else if (this.selectedEstado === 'false') {
        matchesEstado = item.activo_empleado === false;
      }

      return matchesSearch && matchesRol && matchesSucursal && matchesEstado;
    });
  }

  get paginatedEmployees(): EmpleadoUsuario[] {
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

  private getEmptyEmployee(): EmpleadoUsuario {
    return {
      id_empleado: 0,
      nombre: '',
      sucursal: this.sucursalesDisponibles[0], // Primera sucursal por defecto
      activo_empleado: true,
      id_usuario: 0,
      nombre_usuario: '',
      password: '',
      id_rol: this.roles[1]?.id_rol || 2
    };
  }
  constructor(private router:Router) {}

  goToMain(){
  this.router.navigate(['/admin/main']);
  }
}