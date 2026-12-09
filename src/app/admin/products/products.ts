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

export interface CategoriaProducto {
  idCategoria: number;
  nombre: string;
}

export interface Producto {
  idProducto: number;
  nombre: string;
  precio: number;
  idCategoria: number;
  nombreCategoria: string;
  activo: boolean; // la API no lo manda: sale de en cuál lista viene
}

const API = '/api/v1/gestik';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [CommonModule, FormsModule, Navbar,Footer],
  templateUrl: './products.html',
  styleUrl: './products.css'
})
export class Products {
  // Estados de Modales
  isModalOpen: boolean = false;
  isEditing: boolean = false;
  isDeleteModalOpen: boolean = false;

  // Producto a eliminar
  productToDelete: Producto | null = null;

  // Retroalimentación visual
  readonly guardando = signal(false);
  readonly eliminando = signal(false);
  readonly cambiandoEstado = signal(false);
  readonly tono = statusTone;
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);

  // Filtros y Búsqueda
  searchTerm: string = '';
  selectedCategoriaId: number | '' = '';
  selectedEstado: string = '';

  // Paginación
  currentPage: number = 1;
  pageSize: number = 10;

  readonly categorias = signal<CategoriaProducto[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);

  constructor(private router:Router) {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const [categorias, activos, inactivos] = await Promise.all([
        firstValueFrom(this.http.get<CategoriaProducto[]>(`${API}/categorias-producto`)),
        firstValueFrom(this.http.get<Producto[]>(`${API}/productos`)),
        firstValueFrom(this.http.get<Producto[]>(`${API}/productos/inactivos`)),
      ]);
      this.categorias.set(categorias);
      this.productos.set([
        ...activos.map(p => ({ ...p, activo: true })),
        ...inactivos.map(p => ({ ...p, activo: false })),
      ].sort((a, b) => a.idProducto - b.idProducto));
      this.currentPage = Math.min(this.currentPage, this.totalPages);
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  goToMain(){
  this.router.navigate(['/admin/main']);
  }

  // Formulario actual
  currentProducto: Producto = this.getEmptyProducto();

  get countActivos(): number {
    return this.productos().filter(p => p.activo).length;
  }

  // --- Modal Formulario (Crear / Editar) ---
  openCreateModal(): void {
    this.isEditing = false;
    this.currentProducto = this.getEmptyProducto();
    this.isModalOpen = true;
  }

  openEditModal(producto: Producto): void {
    this.isEditing = true;
    this.currentProducto = { ...producto };
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.isEditing = false;
    this.currentProducto = this.getEmptyProducto();
  }

  // RN-02-01
  get datosValidos(): boolean {
    const { nombre, precio, idCategoria } = this.currentProducto;
    return !!nombre.trim() && this.precioValido && !!idCategoria;
  }

  get precioValido(): boolean {
    const precio = this.currentProducto.precio;
    return precio > 0 && Number(precio.toFixed(2)) === precio;
  }

  async saveProduct(event: Event): Promise<void> {
    event.preventDefault();
    if (this.guardando() || !this.datosValidos) return;

    const editando = this.isEditing;
    const { idProducto, precio, idCategoria } = this.currentProducto;
    const nombre = this.currentProducto.nombre.trim();
    const datos = { nombre, precio, idCategoria };

    this.guardando.set(true);
    try {
      await firstValueFrom(editando
        ? this.http.put(`${API}/productos/${idProducto}`, datos)
        : this.http.post(`${API}/productos`, datos));
    } catch {
      return; // el interceptor ya avisó; el formulario queda abierto
    } finally {
      this.guardando.set(false);
    }

    this.closeModal();
    this.resetPagination();
    this.toast.exito(
      editando ? 'Cambios guardados' : 'Producto registrado',
      editando ? `Se actualizó "${nombre}".` : `"${nombre}" ya aparece en el catálogo.`
    );
    await this.cargar();
  }

  // --- Modal de Eliminación ---
  openDeleteModal(producto: Producto): void {
    this.productToDelete = producto;
    this.isDeleteModalOpen = true;
  }

  closeDeleteModal(): void {
    this.productToDelete = null;
    this.isDeleteModalOpen = false;
  }

  async confirmDelete(): Promise<void> {
    const producto = this.productToDelete;
    if (!producto || this.eliminando()) return;
    this.eliminando.set(true);
    try {
      await firstValueFrom(this.http.delete(`${API}/productos/${producto.idProducto}`));
    } catch {
      return;
    } finally {
      this.eliminando.set(false);
    }
    this.closeDeleteModal();
    this.toast.exito('Producto eliminado', `"${producto.nombre}" se quitó del catálogo.`);
    await this.cargar();
  }

  // --- Activar / Desactivar ---
  async toggleEstado(producto: Producto): Promise<void> {
    if (this.cambiandoEstado()) return;
    const url = `${API}/productos/${producto.idProducto}`;
    this.cambiandoEstado.set(true);
    try {
      await firstValueFrom(producto.activo
        ? this.http.delete(url)
        : this.http.patch(`${url}/reactivar`, null));
      this.toast.info(
        producto.activo ? 'Producto desactivado' : 'Producto activado',
        `"${producto.nombre}" quedó marcado como ${producto.activo ? 'inactivo' : 'activo'}.`
      );
      await this.cargar();
    } catch {
      // el interceptor ya avisó
    } finally {
      this.cambiandoEstado.set(false);
    }
  }

  // --- Filtros y Búsqueda ---
  onFilterChange(): void {
    this.resetPagination();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.resetPagination();
  }

  clearAllFilters(): void {
    this.searchTerm = '';
    this.selectedCategoriaId = '';
    this.selectedEstado = '';
    this.resetPagination();
  }

  get hasActiveFilters(): boolean {
    return Boolean(this.searchTerm.trim() || this.selectedCategoriaId !== '' || this.selectedEstado !== '');
  }

  get filteredProductos(): Producto[] {
    const term = this.searchTerm.trim().toLowerCase();

    return this.productos().filter(item => {
      const matchesSearch = !term ||
        item.nombre.toLowerCase().includes(term) ||
        item.idProducto.toString().includes(term) ||
        item.nombreCategoria.toLowerCase().includes(term);

      const matchesCategoria = this.selectedCategoriaId === '' ||
        item.idCategoria === this.selectedCategoriaId;

      const matchesEstado = !this.selectedEstado || String(item.activo) === this.selectedEstado;

      return matchesSearch && matchesCategoria && matchesEstado;
    });
  }

  // --- Paginación ---
  get paginatedProductos(): Producto[] {
    const startIndex = (this.currentPage - 1) * this.pageSize;
    return this.filteredProductos.slice(startIndex, startIndex + this.pageSize);
  }

  get totalPages(): number {
    return Math.ceil(this.filteredProductos.length / this.pageSize) || 1;
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
    }
  }

  private resetPagination(): void {
    this.currentPage = 1;
  }

  private getEmptyProducto(): Producto {
    return {
      idProducto: 0,
      nombre: '',
      precio: 0.00,
      idCategoria: this.categorias()[0]?.idCategoria ?? 0,
      nombreCategoria: '',
      activo: true
    };
  }
  
}