import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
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
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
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

  /** Cliente existente (id 5) con una dirección (id 8) y una orden válida con pantalla y material. */
  async function capturarOrden() {
    await responderCatalogos();
    const f = component.registroForm;
    f.patchValue({ medioContacto: 3, fechaInstalacion: '2026-12-20', horaInstalacion: '10:00', formaPago: 1 });
    f.get('telefono')!.setValue('5512345678');
    http.expectOne(r => r.url === `${API}/clientes`).flush([
      { idCliente: 5, nombre: 'Carlos Ramírez', empresa: null, telefono: '5512345678', correo: null },
    ]);
    await new Promise(r => setTimeout(r));
    f.get('idCliente')!.setValue(5);
    http.expectOne(`${API}/clientes/5/direcciones`).flush([
      { idDireccion: 8, direccion: 'Av. Hidalgo 120', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null, idCliente: 5 },
    ]);
    await new Promise(r => setTimeout(r));
    f.get('idDireccion')!.setValue(8);
    component.datosServicio.at(0).patchValue({ tamanoPantallas: '49-55', muroFirme: 1000 });
    component.materiales.at(0).patchValue({ idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150 });
    f.patchValue({ ivaServicio: 0.16, ivaMaterial: 0.16 });
    component.alternarTecnico(1);
    component.alternarTecnico(9);
  }

  const ordenServidor = {
    idOrden: 30, folio: 'PL-0009', fechaCreacion: '2026-12-10', fechaInstalacion: '2026-12-20', horaInstalacion: '10:00',
    observaciones: null, ivaServicioTasa: 0.16, ivaMaterialTasa: 0.16, subtotal: 1300, iva: 208, total: 1508,
    anticipo: 0, saldo: 1508, idCliente: 5, nombreCliente: 'Carlos Ramírez', idDireccion: 8,
    direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100', idMedioContacto: 3, medioContacto: 'Teléfono',
    idEmpleado: 4, nombreEmpleado: 'María López', idEstatusPago: 3, estatusPago: 'Sin pagar', idMetodo: 1,
    metodoPago: 'Efectivo', idDisponibilidad: null, disponibilidad: null,
    pantallas: [{ idPantalla: 1, tamanoPantallas: '49-55', muroFirme: 1000, plafonFalso: 0, techo: 0, desmontaje: 0, total: 1000 }],
    materiales: [{ idMaterial: 1, idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150, total: 300 }],
    soportes: [], tecnicos: [] as { idEmpleado: number; nombre: string }[],
  };

  it('guarda la orden con ids, sin filas vacías ni totales, y luego asigna los técnicos', async () => {
    await capturarOrden();
    expect(component.totalPagar).toBe(1508);
    const guardado = component.guardar();
    await new Promise(r => setTimeout(r));

    const post = http.expectOne(`${API}/ordenes-servicio`);
    expect(post.request.body).toEqual(expect.objectContaining({
      idCliente: 5, idDireccion: 8, idMedioContacto: 3, idEmpleado: 4, idEstatusPago: 3, idMetodo: 1,
      idDisponibilidad: null, ivaServicioTasa: 0.16, horaInstalacion: '10:00',
    }));
    expect(post.request.body.pantallas.length).toBe(1);
    expect(post.request.body.materiales).toEqual([{ idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150 }]);
    expect(post.request.body.soportes).toEqual([]);
    expect(post.request.body.total).toBeUndefined();
    post.flush({ mensaje: 'ok', datos: ordenServidor });
    await new Promise(r => setTimeout(r));

    const put = http.expectOne(`${API}/ordenes-servicio/30/tecnicos`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ idEmpleados: [1, 9] });
    put.flush({ mensaje: 'ok', datos: { ...ordenServidor, tecnicos: [{ idEmpleado: 1, nombre: 'Juan Pérez' }, { idEmpleado: 9, nombre: 'Técnico sin sucursal' }] } });
    await guardado;

    expect(component.guardadoOk).toBe(true);
    expect(component.registroForm.disabled).toBe(true);
    expect(component.registroForm.getRawValue().folio).toBe('PL-0009');

    component.abrirPdf();
    expect(component.datosPdf).toEqual(expect.objectContaining({
      folio: 'PL-0009', telefono: '5512345678', colonia: 'Centro', tecnicos: ['Juan Pérez', 'Técnico sin sucursal'],
    }));
    expect(component.datosPdf.totales.total).toBe(1508);
  });

  it('si fallan los técnicos la orden queda guardada y no se vuelve a crear', async () => {
    await capturarOrden();
    const guardado = component.guardar();
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio`).flush({ mensaje: 'ok', datos: ordenServidor });
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio/30/tecnicos`).flush(null, { status: 500, statusText: 'Error' });
    await guardado;

    expect(component.guardadoOk).toBe(true);
    await component.guardar();
    http.expectNone(`${API}/ordenes-servicio`);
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

describe('Formsaller en edición', () => {
  let component: Formsaller;
  let fixture: ComponentFixture<Formsaller>;
  let http: HttpTestingController;

  const guardada = {
    idOrden: 30, folio: 'TX-0009', fechaCreacion: '2020-01-01', fechaInstalacion: '2020-01-05', horaInstalacion: '10:00',
    observaciones: 'Llamar antes', ivaServicioTasa: 0.16, ivaMaterialTasa: 0, subtotal: 1450, iva: 160, total: 1610,
    anticipo: 500, saldo: 1110, idCliente: 5, nombreCliente: 'Carlos Ramírez', idDireccion: 8,
    direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100', idMedioContacto: 3, medioContacto: 'Teléfono',
    idEmpleado: 1, nombreEmpleado: 'Juan Pérez', idEstatusPago: 2, estatusPago: 'Anticipo', idMetodo: 1,
    metodoPago: 'Efectivo', idDisponibilidad: 1, disponibilidad: 'Llevar soporte',
    pantallas: [{ idPantalla: 1, tamanoPantallas: '49-55', muroFirme: 1000, plafonFalso: 0, techo: 0, desmontaje: 0, total: 1000 }],
    materiales: [{ idMaterial: 1, idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150, total: 300 }],
    soportes: [{ idSoporte: 1, descripcion: 'Fijo', cantidad: 1, precioUnitario: 150, total: 150 }],
    tecnicos: [{ idEmpleado: 9, nombre: 'Técnico sin sucursal' }],
  };
  const cliente = { idCliente: 5, nombre: 'Carlos Ramírez', empresa: null, telefono: '5512345678', correo: null };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Formsaller],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '30' }) } } },
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Formsaller);
    component = fixture.componentInstance;
    fixture.detectChanges();

    for (const [ruta, datos] of Object.entries(catalogos)) http.expectOne(`${API}/${ruta}`).flush(datos);
    http.expectOne(`${API}/sucursales`).flush([{ idSucursal: 1, prefijoFolio: 'TX' }, { idSucursal: 2, prefijoFolio: 'PL' }]);
    http.expectOne(`${API}/ordenes-servicio/30`).flush(guardada);
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/clientes/5`).flush(cliente);
    await new Promise(r => setTimeout(r));
    http.expectOne(r => r.url === `${API}/clientes`).flush([cliente]);
    http.expectOne(`${API}/clientes/5/direcciones`).flush([
      { idDireccion: 8, direccion: 'Av. Hidalgo 120', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null, idCliente: 5 },
    ]);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
  });

  it('carga la orden guardada: cabecera, filas, técnicos y responsables de la sucursal del folio', () => {
    const v = component.registroForm.getRawValue();
    expect(v).toEqual(expect.objectContaining({
      folio: 'TX-0009', fecha: '2020-01-01', empleadoResponsable: 1, estatus: 2, anticipo: 500, ivaServicio: 0.16,
      idCliente: 5, idDireccion: 8, colonia: 'Centro', tecnicos: [9], disponibilidad: 1,
    }));
    expect(component.datosServicio.length).toBe(1);
    expect(component.materiales.at(0).value).toEqual(expect.objectContaining({ idProducto: 7, cantidad: 2 }));
    expect(component.totalPagar).toBe(1610);
    expect(component.responsables.map(e => e.idEmpleado)).toEqual([1]); // María (PL) queda fuera
    expect(fixture.nativeElement.textContent).toContain('Editar orden TX-0009');
  });

  it('la fecha guardada aunque ya pasó es válida; otra fecha pasada no', () => {
    const c = component.registroForm.get('fechaInstalacion')!;
    expect(c.valid).toBe(true);
    c.setValue('2020-01-06');
    expect(c.hasError('fechaPasada')).toBe(true);
  });

  it('guarda con PUT y no llama a técnicos si no cambiaron', async () => {
    const guardado = component.guardar();
    await new Promise(r => setTimeout(r));
    const put = http.expectOne(`${API}/ordenes-servicio/30`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.soportes).toEqual([{ descripcion: 'Fijo', cantidad: 1, precioUnitario: 150 }]);
    put.flush({ mensaje: 'ok', datos: guardada });
    await guardado;
    http.expectNone(`${API}/ordenes-servicio/30/tecnicos`);
    expect(component.guardadoOk).toBe(true);
  });

  it('si cambian los técnicos los envía después del PUT', async () => {
    component.alternarTecnico(1);
    const guardado = component.guardar();
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio/30`).flush({ mensaje: 'ok', datos: guardada });
    await new Promise(r => setTimeout(r));
    const tec = http.expectOne(`${API}/ordenes-servicio/30/tecnicos`);
    expect(tec.request.body).toEqual({ idEmpleados: [9, 1] });
    tec.flush({ mensaje: 'ok', datos: guardada });
    await guardado;
  });
});
