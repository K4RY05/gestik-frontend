import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Products } from './products';

const API = '/api/v1/gestik';
const categoria = { idCategoria: 2, nombre: 'Soportes' };
const producto = { idProducto: 1, nombre: 'NB-X200', precio: 199.99, idCategoria: 2, nombreCategoria: 'Soportes' };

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

  async function responder(productos = [producto]) {
    http.expectOne(`${API}/categorias-producto`).flush([categoria]);
    http.expectOne(`${API}/productos`).flush(productos);
    await fixture.whenStable();
  }

  it('muestra los productos de la API', async () => {
    await responder();
    expect(fixture.nativeElement.textContent).toContain('NB-X200');
    expect(component.cargando()).toBe(false);
  });

  it('si la carga falla lo dice y permite reintentar', async () => {
    http.expectOne(`${API}/categorias-producto`).flush([categoria]);
    http.expectOne(`${API}/productos`).flush(null, { status: 504, statusText: 'Timeout' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No pudimos cargar los productos');
    component.cargar();
    await responder();
    expect(component.errorCarga()).toBe(false);
  });
});
