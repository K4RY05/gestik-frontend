import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { esperarRespuesta } from '../../shared/ui/espera';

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
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);

  // Filtros y Búsqueda
  searchTerm: string = '';
  selectedCategoriaId: number | '' = '';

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
      const [categorias, productos] = await Promise.all([
        firstValueFrom(this.http.get<CategoriaProducto[]>(`${API}/categorias-producto`)),
        firstValueFrom(this.http.get<Producto[]>(`${API}/productos`)),
      ]);
      this.categorias.set(categorias);
      this.productos.set(productos);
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

  async saveProduct(event: Event): Promise<void> {
    event.preventDefault();

    if (this.guardando() || !this.currentProducto.nombre.trim() || this.currentProducto.precio <= 0 || !this.currentProducto.idCategoria) {
      return;
    }

    this.guardando.set(true);
    await esperarRespuesta();
    this.guardando.set(false);
    const editando = this.isEditing;
    const nombre = this.currentProducto.nombre.trim();

    const producto = { ...this.currentProducto, nombre };
    this.productos.update(lista => editando
      ? lista.map(p => p.idProducto === producto.idProducto ? producto : p)
      : [producto, ...lista]);

    this.closeModal();
    this.resetPagination();
    this.toast.exito(
      editando ? 'Cambios guardados' : 'Producto registrado',
      editando ? `Se actualizó "${nombre}".` : `"${nombre}" ya aparece en el catálogo.`
    );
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
    if (this.eliminando()) return;
    const nombre = this.productToDelete?.nombre;
    this.eliminando.set(true);
    await esperarRespuesta();
    this.eliminando.set(false);
    if (this.productToDelete) {
      const id = this.productToDelete.idProducto;
      this.productos.update(lista => lista.filter(p => p.idProducto !== id));
    }
    this.closeDeleteModal();
    
    // Si la página quedó vacía al borrar, regresar una página
    if (this.currentPage > this.totalPages) {
      this.currentPage = Math.max(1, this.totalPages);
    }
    if (nombre) this.toast.exito('Producto eliminado', `"${nombre}" se quitó del catálogo.`);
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
    this.resetPagination();
  }

  get hasActiveFilters(): boolean {
    return Boolean(this.searchTerm.trim() || this.selectedCategoriaId !== '');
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

      return matchesSearch && matchesCategoria;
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
      nombreCategoria: ''
    };
  }
  
}