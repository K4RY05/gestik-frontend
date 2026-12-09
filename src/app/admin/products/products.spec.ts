import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Products } from './products';

const API = '/api/v1/gestik';
const categoria = { idCategoria: 2, nombre: 'Soportes' };
const producto = { idProducto: 1, nombre: 'NB-X200', precio: 199.99, idCategoria: 2, nombreCategoria: 'Soportes', activo: true };

describe('Products', () => {
  let component: Products;
  let fixture: ComponentFixture<Products>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Products],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Products);
    component = fixture.componentInstance;
  });

  async function responder(productos = [producto], inactivos: typeof productos = []) {
    http.expectOne(`${API}/categorias-producto`).flush([categoria]);
    http.expectOne(`${API}/productos`).flush(productos);
    http.expectOne(`${API}/productos/inactivos`).flush(inactivos);
    await fixture.whenStable();
  }

  it('muestra los productos de la API', async () => {
    await responder();
    expect(fixture.nativeElement.textContent).toContain('NB-X200');
    expect(component.cargando()).toBe(false);
  });

  it('si la carga falla lo dice y permite reintentar', async () => {
    http.expectOne(`${API}/categorias-producto`).flush([categoria]);
    const inactivos = http.expectOne(`${API}/productos/inactivos`);
    http.expectOne(`${API}/productos`).flush(null, { status: 504, statusText: 'Timeout' });
    inactivos.flush([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No pudimos cargar los productos');
    component.cargar();
    await responder();
    expect(component.errorCarga()).toBe(false);
  });

  const enviar = () => component.saveProduct(new Event('submit'));

  it('crea el producto y vuelve a pedir la lista', async () => {
    await responder([]);
    component.openCreateModal();
    Object.assign(component.currentProducto, { nombre: '  MK-1 ', precio: 100 });
    const guardado = enviar();
    const alta = http.expectOne(`${API}/productos`);
    expect(alta.request.method).toBe('POST');
    expect(alta.request.body).toEqual({ nombre: 'MK-1', precio: 100, idCategoria: 2 });
    alta.flush({}, { status: 201, statusText: 'Created' });
    await Promise.resolve();
    await responder();
    await guardado;
    expect(component.isModalOpen).toBe(false);
    expect(component.productos()).toHaveLength(1);
  });

  it('si el servidor rechaza, el formulario sigue abierto con lo capturado', async () => {
    await responder();
    component.openEditModal(producto);
    const guardado = enviar();
    http.expectOne(`${API}/productos/1`).flush({ mensaje: 'Nombre repetido' }, { status: 409, statusText: 'Conflict' });
    await guardado;
    expect(component.isModalOpen).toBe(true);
    expect(component.currentProducto.nombre).toBe('NB-X200');
  });

  it('no envía un precio 0 o con 3 decimales', async () => {
    await responder();
    component.openCreateModal();
    for (const precio of [0, 1.234]) {
      Object.assign(component.currentProducto, { nombre: 'MK-1', precio });
      await enviar();
    }
    http.expectNone(`${API}/productos`);
  });

  it('activa un producto inactivo y desactiva uno activo', async () => {
    await responder([], [producto]);
    expect(component.countActivos).toBe(0);

    const activar = component.toggleEstado(component.productos()[0]);
    const patch = http.expectOne(`${API}/productos/1/reactivar`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({});
    await Promise.resolve();
    await responder();
    await activar;
    expect(component.countActivos).toBe(1);

    const desactivar = component.toggleEstado(component.productos()[0]);
    const baja = http.expectOne(`${API}/productos/1`);
    expect(baja.request.method).toBe('DELETE');
    baja.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    await responder([], [producto]);
    await desactivar;
    expect(component.countActivos).toBe(0);
  });

  it('elimina el producto y vuelve a pedir la lista', async () => {
    await responder();
    component.openDeleteModal(producto);
    const borrado = component.confirmDelete();
    const baja = http.expectOne(`${API}/productos/1`);
    expect(baja.request.method).toBe('DELETE');
    baja.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    await responder([]);
    await borrado;
    expect(component.productos()).toHaveLength(0);
  });
});
