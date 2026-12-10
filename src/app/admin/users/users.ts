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
import { Sesion } from '../../auth/sesion';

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
  /** El nombre que ya tiene en la BD: si no cambia, no hace falta consultar su disponibilidad. */
  nombreUsuarioGuardado: string | null;
}

interface DatosUsuario {
  nombreUsuario: string;
  idRol: number;
  password?: string;
}

interface Respuesta<T> {
  mensaje: string;
  datos: T;
}

const API = '/api/v1/gestik';
// RN-03-01: los mismos patrones que valida la API
const USUARIO = /^[A-Za-z0-9._-]{3,50}$/;
const CORREO = /^[^@\s]+@[^@\s][^@\s.]*\.[^@\s]+$/;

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
  readonly cambiandoEstado = signal(false);
  /** Nombre que la API dijo que ya está ocupado; se muestra junto al campo. */
  readonly usuarioOcupado = signal<string | null>(null);
  private readonly sesion = inject(Sesion);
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
    this.usuarioOcupado.set(null);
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
      nombreUsuarioGuardado: e.nombreUsuario,
    };
    this.usuarioOcupado.set(null);
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.isEditing = false;
    this.form = this.formularioVacio(); // RN-03-04: la contraseña no se queda en memoria
  }

  // --- Validación (RN-03-01) ---
  get nombreValido(): boolean {
    const nombre = this.form.nombre.trim();
    return !!nombre && nombre.length <= 75;
  }

  get correoValido(): boolean {
    const correo = this.form.correo.trim();
    return !correo || (correo.length <= 120 && CORREO.test(correo));
  }

  get usuarioValido(): boolean {
    return USUARIO.test(this.form.nombreUsuario.trim());
  }

  /** Obligatoria al crear el acceso; al editar uno que ya existe, en blanco conserva la actual. */
  get passwordValida(): boolean {
    const password = this.form.password;
    if (!password) return this.isEditing && this.form.idUsuario !== null;
    return password.length >= 8 && password.length <= 72 && /\S/.test(password);
  }

  get datosValidos(): boolean {
    return this.nombreValido && this.correoValido && this.usuarioValido && this.passwordValida &&
      !!this.form.idSucursal && !!this.form.idRol;
  }

  // --- Alta y edición (RF-03-03, RF-03-04) ---
  async guardar(event: Event): Promise<void> {
    event.preventDefault();
    if (this.guardando() || !this.datosValidos) return;

    const f = this.form;
    const editando = this.isEditing;
    const nombre = f.nombre.trim();
    const empleado = { nombre, correo: f.correo.trim() || null, idSucursal: f.idSucursal };
    const usuario: DatosUsuario = {
      nombreUsuario: f.nombreUsuario.trim(),
      idRol: f.idRol,
      ...(f.password ? { password: f.password } : {}),
    };

    this.guardando.set(true);
    try {
      await (editando ? this.editar(f, empleado, usuario) : this.registrar(empleado, usuario));
    } catch {
      return; // el interceptor ya avisó; el formulario queda abierto con lo capturado
    } finally {
      this.guardando.set(false);
    }

    this.closeModal();
    this.resetPagination();
    this.toast.exito(
      editando ? 'Cambios guardados' : 'Trabajador registrado',
      editando ? `Se actualizaron los datos de ${nombre}.` : `${nombre} ya puede entrar al sistema.`
    );
    await this.cargar();
  }

  /** RF-03-03 paso 1: si el nombre ya está ocupado no se escribe nada en la BD. */
  private async asegurarDisponible(nombreUsuario: string): Promise<void> {
    const { disponible } = await firstValueFrom(this.http.get<{ disponible: boolean }>(
      `${API}/usuarios/disponible`, { params: { nombreUsuario } }));
    if (!disponible) {
      this.usuarioOcupado.set(nombreUsuario);
      this.toast.error('Usuario no disponible', `"${nombreUsuario}" ya lo usa otra persona. Elige otro.`);
      throw new Error('usuario ocupado');
    }
  }

  private async registrar(empleado: object, usuario: DatosUsuario): Promise<void> {
    await this.asegurarDisponible(usuario.nombreUsuario);
    const cuenta = await firstValueFrom(this.http.post<Respuesta<{ idUsuario: number }>>(`${API}/usuarios`, usuario));
    const idUsuario = cuenta.datos.idUsuario;
    try {
      await firstValueFrom(this.http.post(`${API}/empleados`, { ...empleado, idUsuario }));
    } catch (error) {
      // RF-03-03: sin empleado no debe quedar un acceso suelto
      await firstValueFrom(this.http.delete(`${API}/usuarios/${idUsuario}`)).catch(() => undefined);
      throw error;
    }
  }

  private async editar(f: FormularioPersonal, empleado: object, usuario: DatosUsuario): Promise<void> {
    if (usuario.nombreUsuario !== f.nombreUsuarioGuardado) {
      await this.asegurarDisponible(usuario.nombreUsuario);
    }
    if (f.idUsuario === null) {
      const cuenta = await firstValueFrom(this.http.post<Respuesta<{ idUsuario: number }>>(`${API}/usuarios`, usuario));
      // si el PUT falla, el reintento edita este acceso en vez de duplicarlo
      f.idUsuario = cuenta.datos.idUsuario;
      f.nombreUsuarioGuardado = usuario.nombreUsuario;
    } else {
      await firstValueFrom(this.http.put(`${API}/usuarios/${f.idUsuario}`, usuario));
      f.nombreUsuarioGuardado = usuario.nombreUsuario;
    }
    await firstValueFrom(this.http.put(`${API}/empleados/${f.idEmpleado}`, { ...empleado, idUsuario: f.idUsuario }));
  }

  // --- Activar / Desactivar (RF-03-05) ---
  /** RN-03-03: quien tiene la sesión abierta no puede quitarse el acceso. */
  esPropio(e: Empleado): boolean {
    return e.idUsuario !== null && e.idUsuario === this.sesion.usuario()?.idUsuario;
  }

  async toggleEstado(e: Empleado): Promise<void> {
    if (this.cambiandoEstado() || (e.activo && this.esPropio(e))) return;
    const url = `${API}/empleados/${e.idEmpleado}`;
    this.cambiandoEstado.set(true);
    try {
      await firstValueFrom(e.activo ? this.http.delete(url) : this.http.patch(`${url}/reactivar`, null));
      this.toast.info(
        e.activo ? 'Trabajador desactivado' : 'Trabajador activado',
        e.activo ? `${e.nombre} ya no podrá entrar al sistema.` : `${e.nombre} ya puede entrar con su contraseña de antes.`
      );
      await this.cargar();
    } catch {
      // el interceptor ya avisó
    } finally {
      this.cambiandoEstado.set(false);
    }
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
      nombreUsuarioGuardado: null,
    };
  }

  goToMain() {
    this.router.navigate(['/admin/main']);
  }
}
