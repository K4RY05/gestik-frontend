import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Delivery, calcularTotales } from './delivery';
import { Sesion } from '../../auth/sesion';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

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
        provideRouter([]),
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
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

  const carlos = { idCliente: 1, nombre: 'Carlos Ramírez Soto', empresa: null, telefono: '5512345678', correo: 'c@example.com' };
  const dir1 = { idDireccion: 1, direccion: 'Av. Hidalgo 120', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null, idCliente: 1 };
  const espera = () => new Promise(r => setTimeout(r));

  it('busca al cliente por teléfono, lo elige y trae sus direcciones', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    f.get('tipoEntrega')!.setValue('Domicilio');
    f.get('telefono')!.setValue('5512345678');
    http.expectOne(r => r.url === `${API}/clientes` && r.params.get('telefono') === '5512345678').flush([carlos]);
    await espera();
    expect(f.get('idCliente')!.value).toBe('');
    expect(f.get('idCliente')!.invalid).toBe(true);

    f.get('idCliente')!.setValue(1);
    http.expectOne(`${API}/clientes/1/direcciones`).flush([dir1]);
    await espera();
    expect(f.getRawValue().nombre).toBe('Carlos Ramírez Soto');
    expect(f.get('nombre')!.disabled).toBe(true);
    expect(component.direcciones().length).toBe(1);

    f.get('idDireccion')!.setValue(1);
    expect(f.getRawValue().colonia).toBe('Centro');
    expect(f.get('colonia')!.valid).toBe(true);
  });

  it('sin coincidencias pide los datos del cliente y una dirección nueva', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    f.get('tipoEntrega')!.setValue('Envio');
    f.get('telefono')!.setValue('5500000000');
    http.expectOne(r => r.url === `${API}/clientes`).flush([]);
    await espera();
    expect(f.get('idCliente')!.value).toBe('nuevo');
    expect(f.get('nombre')!.enabled).toBe(true);
    expect(f.get('idDireccion')!.value).toBe('nueva');
    expect(f.get('cp')!.hasError('required')).toBe(true);
    f.get('correo')!.setValue('no-es-correo');
    expect(f.get('correo')!.invalid).toBe(true);
  });

  it('"Es otro cliente" captura uno nuevo aunque haya coincidencias', async () => {
    await responderCatalogos();
    const f = component.registroForm;
    f.get('telefono')!.setValue('5512345678');
    http.expectOne(r => r.url === `${API}/clientes`).flush([carlos]);
    await espera();
    component.otroCliente();
    expect(f.get('idCliente')!.value).toBe('nuevo');
    expect(f.get('nombre')!.value).toBe('');
    expect(f.get('nombre')!.enabled).toBe(true);
  });

  /** Llena un formato de envío para un cliente nuevo con una fila del catálogo. */
  async function llenarClienteNuevo() {
    await responderCatalogos();
    const f = component.registroForm;
    f.patchValue({ medioVenta: 3, tipoEntrega: 'Envio', fechaEntrega: '2099-01-01', formaPago: 4 });
    f.get('telefono')!.setValue('5500000000');
    http.expectOne(r => r.url === `${API}/clientes`).flush([]);
    await espera();
    f.patchValue({ nombre: ' ZZ-prueba ', correo: '', direccion: 'Calle 1', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100' });
    const input = document.createElement('input');
    input.value = 'nb-x200';
    component.productos.at(0).patchValue({ descripcion: 'nb-x200' }); // lo hace el formControlName del campo
    component.alEscribirProducto({ target: input } as unknown as Event, 0);
    f.get('disponibilidad')!.setValue(3);
    const malos = Object.keys(f.controls).filter(k => f.get(k)!.invalid);
    expect([malos, f.errors]).toEqual([[], null]);
  }

  const guardada = {
    idEntrega: 10, folio: 'PL-0007', fecha: '2026-12-10', tipoEntrega: 'Envio', fechaEntrega: '2099-01-01',
    subtotal: 199.99, descuento: 0, costoEnvio: 0, tasaIva: 0.16, iva: 32, total: 231.99, anticipo: 0, saldo: 231.99, detalle: [],
  };

  it('guarda cliente, dirección y entrega en orden con el cuerpo de la API', async () => {
    await llenarClienteNuevo();
    const promesa = component.guardar();

    const cliente = http.expectOne(r => r.method === 'POST' && r.url === `${API}/clientes`);
    expect(cliente.request.body).toEqual({ nombre: 'ZZ-prueba', empresa: null, telefono: '5500000000', correo: null });
    cliente.flush({ mensaje: 'ok', datos: { idCliente: 50 } });
    await espera();

    const dir = http.expectOne(`${API}/clientes/50/direcciones`);
    expect(dir.request.body).toEqual({ direccion: 'Calle 1', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null });
    dir.flush({ mensaje: 'ok', datos: { idDireccion: 70 } });
    await espera();

    const entrega = http.expectOne(`${API}/entregas`);
    expect(entrega.request.body).toEqual({
      tipoEntrega: 'Envio', fechaEntrega: '2099-01-01', observaciones: null, descuento: 0, costoEnvio: 0, tasaIva: 0.16,
      anticipo: 0, idCliente: 50, idVendedor: 4, idMedioContacto: 3, idSucursalSalida: 2, idSucursalEntrega: null,
      idDireccion: 70, idMetodo: 4, idEstatusPago: 3,
      detalle: [{ idProducto: 1, descripcion: 'nb-x200', cantidad: 1, precioUnitario: 199.99 }],
    });
    entrega.flush({ mensaje: 'ok', datos: guardada });
    await promesa;
    fixture.detectChanges();

    expect(component.registroForm.getRawValue().folio).toBe('PL-0007');
    expect(component.totales.total).toBe(231.99);
    expect(component.registroForm.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Entrega PL-0007 guardada');

    component.imprimir();
    expect(component.pdfDatos).toMatchObject({
      folio: 'PL-0007', sucursalSalida: 'Sucursal Plutarco', medioVenta: 'Teléfono', formaPago: 'Tarjeta de Credito',
      disponibilidad: 'Sin pagar', totales: { iva: 32, total: 231.99 },
    });
  });

  it('no imprime antes de guardar: no hay folio todavía', async () => {
    await responderCatalogos();
    const boton: HTMLButtonElement = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent!.includes('Imprimir'));
    expect(boton.disabled).toBe(true);
    component.imprimir();
    expect(component.pdfDatos).toBeNull();
  });

  it('si la entrega falla, al reintentar no vuelve a crear cliente ni dirección', async () => {
    await llenarClienteNuevo();
    let promesa = component.guardar();
    http.expectOne(r => r.method === 'POST' && r.url === `${API}/clientes`).flush({ mensaje: 'ok', datos: { idCliente: 50 } });
    await espera();
    http.expectOne(`${API}/clientes/50/direcciones`).flush({ mensaje: 'ok', datos: { idDireccion: 70 } });
    await espera();
    http.expectOne(`${API}/entregas`).flush({ mensaje: 'Datos inválidos' }, { status: 400, statusText: 'Bad Request' });
    await promesa;
    expect(component.registroForm.enabled).toBe(true);

    promesa = component.guardar();
    await espera();
    const otra = http.expectOne(`${API}/entregas`);
    expect(otra.request.body.idCliente).toBe(50);
    expect(otra.request.body.idDireccion).toBe(70);
    otra.flush({ mensaje: 'ok', datos: guardada });
    await promesa;
    http.verify();
  });

  it('una descripción escrita a mano va sin idProducto', async () => {
    await responderCatalogos();
    const input = document.createElement('input');
    input.value = 'Soporte especial';
    component.alEscribirProducto({ target: input } as unknown as Event, 0);
    expect(component.productos.at(0).value.idProducto).toBeNull();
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
    expect(t.total).toBe(0); // el estimado no se vuelve negativo; el validador marca el descuento
  });

  it('calcula el saldo con el anticipo', () => {
    const t = calcularTotales({ productos: [fila(2, 50)], anticipo: 16 });
    expect(t).toMatchObject({ total: 116, saldo: 100 });
  });
});

describe('Delivery en edición', () => {
  let component: Delivery;
  let fixture: ComponentFixture<Delivery>;
  let http: HttpTestingController;

  const guardada = {
    idEntrega: 3, folio: 'TX-0003', fecha: '2020-01-01', tipoEntrega: 'Domicilio', fechaEntrega: '2020-01-03',
    observaciones: null, subtotal: 399.98, descuento: 0, costoEnvio: 150, tasaIva: 0.16, iva: 88, total: 637.98,
    anticipo: 0, saldo: 637.98, idCliente: 5, nombreCliente: 'Carlos Ramírez', idVendedor: 1, nombreVendedor: 'Juan Pérez',
    idMedioContacto: 3, medioContacto: 'Teléfono', idSucursalSalida: 1, sucursalSalida: 'Sucursal Texcoco',
    idSucursalEntrega: null, sucursalEntrega: null, idDireccion: 8, direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100',
    idMetodo: 4, metodoPago: 'Tarjeta de Credito', idEstatusPago: 3, estatusPago: 'Sin pagar',
    detalle: [{ idProducto: 1, descripcion: 'NB-X200', cantidad: 2, precioUnitario: 199.99 }],
  };
  const cliente = { idCliente: 5, nombre: 'Carlos Ramírez', empresa: null, telefono: '5512345678', correo: null };

  beforeEach(async () => {
    localStorage.setItem('delivery.ultimos', JSON.stringify({ sucursal: 2, vendedor: 4 }));
    await TestBed.configureTestingModule({
      imports: [Delivery],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 4, nombreUsuario: 'maria', idRol: 3, nombreRol: 'Vendedor' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Delivery);
    component = fixture.componentInstance;
    fixture.detectChanges();

    for (const [ruta, datos] of Object.entries(catalogos)) http.expectOne(`${API}/${ruta}`).flush(datos);
    http.expectOne(`${API}/entregas/3`).flush(guardada);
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

  afterEach(() => localStorage.clear());

  it('carga la entrega guardada sin usar los últimos valores recordados', () => {
    const v = component.registroForm.getRawValue();
    expect(v).toEqual(expect.objectContaining({
      folio: 'TX-0003', sucursalSalida: 1, vendedor: 1, tipoEntrega: 'Domicilio', idCliente: 5, idDireccion: 8,
      envio: 150, formaPago: 4, disponibilidad: 3, fechaEntrega: '2020-01-03',
    }));
    expect(component.productos.at(0).value).toEqual(expect.objectContaining({ idProducto: 1, cantidad: 2, precio: 199.99 }));
    expect(component.totales.total).toBe(637.98);
    expect(component.vendedores.map(e => e.idEmpleado)).toEqual([1]);
    expect(component.registroForm.get('fechaEntrega')!.valid).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Editar entrega TX-0003');
  });

  it('guarda con PUT y no toca los últimos valores recordados', async () => {
    component.registroForm.patchValue({ tipoEntrega: 'Sucursal' });
    component.registroForm.patchValue({ sucursalEntrega: 1 });
    const guardado = component.guardar();
    await new Promise(r => setTimeout(r));
    const put = http.expectOne(`${API}/entregas/3`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(expect.objectContaining({ tipoEntrega: 'Sucursal', idSucursalEntrega: 1, idDireccion: null }));
    put.flush({ mensaje: 'ok', datos: { ...guardada, tipoEntrega: 'Sucursal', idSucursalEntrega: 1, idDireccion: null } });
    await guardado;
    expect(component.guardadoOk).toBe(true);
    expect(JSON.parse(localStorage.getItem('delivery.ultimos')!)).toEqual({ sucursal: 2, vendedor: 4 });
  });
});
