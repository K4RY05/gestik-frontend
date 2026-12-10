import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Formsaller, calcularTotales } from './formsaller';
import { Sesion } from '../../auth/sesion';

const API = '/api/v1/gestik';
const catalogos: Record<string, unknown[]> = {
  empleados: [
    { idEmpleado: 1, nombre: 'Juan Pérez', idSucursal: 1, idUsuario: 1 },
    { idEmpleado: 4, nombre: 'María López', idSucursal: 2, idUsuario: 4 },
    { idEmpleado: 9, nombre: 'Técnico sin sucursal', idSucursal: null, idUsuario: null },
  ],
  'medios-contacto': [{ idMedioContacto: 3, nombre: 'Teléfono' }],
  'estatus-pago': [
    { idEstatusPago: 1, nombre: 'Pagado' },
    { idEstatusPago: 2, nombre: 'Anticipo' },
    { idEstatusPago: 3, nombre: 'Sin pagar' },
  ],
  'metodos-pago': [{ idMetodo: 1, tipo: 'Efectivo' }],
  disponibilidades: [{ idDisponibilidad: 1, nombre: 'Llevar soporte' }],
  productos: [{ idProducto: 7, nombre: 'Cable HDMI', precio: 150 }],
};

describe('Formsaller', () => {
  let component: Formsaller;
  let fixture: ComponentFixture<Formsaller>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Formsaller],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Sesion, useValue: { usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Formsaller);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function responderCatalogos() {
    for (const [ruta, datos] of Object.entries(catalogos)) http.expectOne(`${API}/${ruta}`).flush(datos);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
  }

  it('propone al responsable de la sesión y «Sin pagar»; responsables solo con sucursal', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    expect(f.get('empleadoResponsable')!.value).toBe(4);
    expect(f.get('estatus')!.value).toBe(3);
    expect(component.responsables.map(e => e.idEmpleado)).toEqual([1, 4]);
    // Cualquier empleado puede ser técnico, también el que no tiene sucursal
    expect(component.empleados().length).toBe(3);
  });

  it('el material elegido del catálogo lleva su idProducto, cantidad 1 y precio de lista', async () => {
    await responderCatalogos();
    const fila = component.materiales.at(0);
    fila.get('descripcion')!.setValue('cable hdmi');
    component.alEscribirMaterial({ target: { value: 'cable hdmi' } } as unknown as Event, 0);
    expect(fila.value).toEqual(expect.objectContaining({ idProducto: 7, cantidad: 1, precioUnitario: 150 }));

    fila.get('descripcion')!.setValue('Otro material');
    component.alEscribirMaterial({ target: { value: 'Otro material' } } as unknown as Event, 0);
    expect(fila.get('idProducto')!.value).toBeNull();
  });

  it('los técnicos son opcionales y se alternan', async () => {
    await responderCatalogos();
    expect(component.registroForm.get('tecnicos')!.valid).toBe(true);
    component.alternarTecnico(9);
    component.alternarTecnico(1);
    component.alternarTecnico(9);
    expect(component.registroForm.get('tecnicos')!.value).toEqual([1]);
  });

  it('el anticipo ajusta el estatus por id', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    component.datosServicio.at(0).patchValue({ tamanoPantallas: '32-43', muroFirme: 1000 });
    f.get('anticipo')!.setValue(500);
    expect(f.get('estatus')!.value).toBe(2);
    f.get('anticipo')!.setValue(1000);
    expect(f.get('estatus')!.value).toBe(1);
  });
});

describe('calcularTotales (orden de servicio)', () => {
  it('redondea el IVA de cada sección por separado y los soportes van sin IVA, como el trigger', () => {
    const t = calcularTotales({
      datosServicio: [{ muroFirme: 100.03 }],
      materiales: [{ cantidad: 1, precioUnitario: 100.03 }],
      soportes: [{ cantidad: 2, precioUnitario: 50 }],
      ivaServicio: 0.16, ivaMaterial: 0.16, anticipo: 100,
    });
    // 100.03 × 0.16 = 16.0048 → 16.00 por sección (no 32.01 sumando antes)
    expect(t).toEqual({ subtotal: 300.06, iva: 32, total: 332.06, anticipo: 100, saldo: 232.06 });
  });

  it('sin IVA en una sección solo grava la otra', () => {
    const t = calcularTotales({
      datosServicio: [{ muroFirme: 1000 }],
      materiales: [{ cantidad: 2, precioUnitario: 250 }],
      ivaServicio: 0.16, ivaMaterial: 0,
    });
    expect(t.iva).toBe(160);
    expect(t.total).toBe(1660);
  });
});
