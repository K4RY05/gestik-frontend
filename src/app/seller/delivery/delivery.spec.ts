import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Delivery, calcularTotales } from './delivery';
import { Sesion } from '../../auth/sesion';

const API = '/api/v1/gestik';
const catalogos: Record<string, unknown[]> = {
  sucursales: [
    { idSucursal: 1, nombre: 'Sucursal Texcoco', prefijoFolio: 'TX', folioUltimo: 3 },
    { idSucursal: 2, nombre: 'Sucursal Plutarco', prefijoFolio: 'PL', folioUltimo: 2 },
  ],
  empleados: [
    { idEmpleado: 1, nombre: 'Juan Pérez', idSucursal: 1, idUsuario: 1 },
    { idEmpleado: 4, nombre: 'María López', idSucursal: 2, idUsuario: 4 },
    { idEmpleado: 9, nombre: 'Sin sucursal', idSucursal: null, idUsuario: null },
  ],
  'medios-contacto': [{ idMedioContacto: 3, nombre: 'Teléfono' }],
  'metodos-pago': [{ idMetodo: 4, tipo: 'Tarjeta de Credito' }],
  'estatus-pago': [
    { idEstatusPago: 1, nombre: 'Pagado' },
    { idEstatusPago: 2, nombre: 'Anticipo' },
    { idEstatusPago: 3, nombre: 'Sin pagar' },
  ],
  productos: [{ idProducto: 1, nombre: 'NB-X200', precio: 199.99 }],
};

describe('Delivery', () => {
  let component: Delivery;
  let fixture: ComponentFixture<Delivery>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Delivery],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Sesion, useValue: { usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Delivery);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function responderCatalogos(fallar?: string) {
    for (const [ruta, datos] of Object.entries(catalogos)) {
      const req = http.expectOne(`${API}/${ruta}`);
      if (ruta === fallar) req.flush(null, { status: 504, statusText: 'Timeout' });
      else req.flush(datos);
    }
    await new Promise(r => setTimeout(r)); // deja terminar el await de cargar()
    fixture.detectChanges();
  }

  it('muestra los catálogos de la API', async () => {
    await responderCatalogos();
    const texto: string = fixture.nativeElement.textContent;
    expect(texto).toContain('Sucursal Texcoco');
    expect(texto).toContain('Teléfono');
    expect(texto).toContain('Tarjeta de Credito');
    expect(texto).toContain('Anticipo');
    expect(component.cargando()).toBe(false);
  });

  it('solo ofrece vendedores con sucursal y preselecciona al de la sesión con su sucursal', async () => {
    await responderCatalogos();
    expect(component.empleados().map(e => e.idEmpleado)).toEqual([1, 4]);
    expect(component.registroForm.get('vendedor')!.value).toBe(4);
    expect(component.registroForm.get('sucursalSalida')!.value).toBe(2);
  });

  it('si la carga falla lo dice y permite reintentar', async () => {
    await responderCatalogos('productos');
    expect(component.errorCarga()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('No pudimos cargar los catálogos');
    component.cargar();
    await responderCatalogos();
    expect(component.errorCarga()).toBe(false);
  });

  it('propone el estatus de pago según el anticipo con los nombres de la API', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    component.productos.at(0).patchValue({ cantidad: 1, descripcion: 'NB-X200', precio: 100 });
    f.get('anticipo')!.setValue(10);
    expect(f.get('disponibilidad')!.value).toBe(2);
  });
});

describe('calcularTotales', () => {
  const fila = (cantidad: number, precio: number) => ({ cantidad, descripcion: 'x', precio });

  it('suma el IVA con redondeo half-up como la API', () => {
    const t = calcularTotales({ productos: [fila(1, 199.99)] });
    expect(t).toMatchObject({ subtotal: 199.99, iva: 32, total: 231.99 });
  });

  it('coincide con las entregas del script de la BD (TX-0003 y PL-0002)', () => {
    const tx = calcularTotales({ productos: [fila(1, 199.99), fila(2, 99.99)], tipoEntrega: 'Domicilio', envio: 150 });
    expect(tx).toMatchObject({ subtotal: 399.97, iva: 88, total: 637.97 });
    const pl = calcularTotales({ productos: [fila(2, 499.99), fila(1, 349.99)], tipoEntrega: 'Envio', descuento: 100, envio: 250 });
    expect(pl).toMatchObject({ subtotal: 1349.97, iva: 240, total: 1739.97 });
  });

  it('no cobra envío en sucursal y no recorta el descuento', () => {
    const t = calcularTotales({ productos: [fila(1, 100)], tipoEntrega: 'Sucursal', envio: 50, descuento: 120 });
    expect(t.envio).toBe(0);
    expect(t.descuento).toBe(120);
  });

  it('calcula el saldo con el anticipo', () => {
    const t = calcularTotales({ productos: [fila(2, 50)], anticipo: 16 });
    expect(t).toMatchObject({ total: 116, saldo: 100 });
  });
});
