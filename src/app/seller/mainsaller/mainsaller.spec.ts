import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Mainsaller } from './mainsaller';
import { Sesion } from '../../auth/sesion';

const API = '/api/v1/gestik';

const orden = (id: number, fecha: string, tecnicos: { idEmpleado: number; nombre: string }[] = []) => ({
  idOrden: id, folio: `TX-00${id}`, fechaCreacion: fecha, fechaInstalacion: '2026-12-20', horaInstalacion: '10:00',
  observaciones: null, ivaServicioTasa: 0.16, ivaMaterialTasa: 0.16, subtotal: 1000, iva: 160, total: 1160,
  anticipo: 0, saldo: 1160, idCliente: 5, nombreCliente: 'Carlos Ramírez', idDireccion: 8,
  direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100', idMedioContacto: 1, medioContacto: 'WhatsApp',
  idEmpleado: 2, nombreEmpleado: 'Ana Martínez', idEstatusPago: 3, estatusPago: 'Sin pagar', idMetodo: 1,
  metodoPago: 'Efectivo', idDisponibilidad: null, disponibilidad: null,
  pantallas: [], materiales: [], soportes: [], tecnicos,
});

const entrega = {
  idEntrega: 3, folio: 'TX-0003', fecha: '2026-12-01', tipoEntrega: 'Domicilio', fechaEntrega: '2026-12-05',
  observaciones: null, subtotal: 399.97, descuento: 0, costoEnvio: 150, tasaIva: 0.16, iva: 88, total: 637.97,
  anticipo: 0, saldo: 637.97, idCliente: 5, nombreCliente: 'Carlos Ramírez', idVendedor: 2, nombreVendedor: 'Ana Martínez',
  idMedioContacto: 1, medioContacto: 'WhatsApp', idSucursalSalida: 1, sucursalSalida: 'Sucursal Texcoco',
  idSucursalEntrega: null, sucursalEntrega: null, idDireccion: 8, direccion: 'Av. Hidalgo 120',
  idMetodo: 1, metodoPago: 'Efectivo', idEstatusPago: 3, estatusPago: 'Sin pagar',
  detalle: [{ idProducto: 1, descripcion: 'NB-X200', cantidad: 2, precioUnitario: 199.99 }],
};

describe('Mainsaller', () => {
  let component: Mainsaller;
  let fixture: ComponentFixture<Mainsaller>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Mainsaller],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: Sesion, useValue: { usuario: () => ({ idUsuario: 2, nombreUsuario: 'amartinezh', idRol: 3, nombreRol: 'Vendedor' }) } },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Mainsaller);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function responder() {
    http.expectOne(`${API}/ordenes-servicio`).flush([
      orden(1, '2026-12-01', [{ idEmpleado: 3, nombre: 'Luis Gómez' }]), orden(4, '2026-12-09'), orden(2, '2026-12-09'),
    ]);
    http.expectOne(`${API}/entregas`).flush([entrega]);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
  }

  it('lista lo más reciente primero y cuenta órdenes, sin técnico y entregas', async () => {
    await responder();
    expect(component.ordenes().map(o => o.idOrden)).toEqual([4, 2, 1]);
    expect(component.sinTecnico()).toBe(2);
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('amartinezh');
    expect(texto).toContain('Sin técnico');
    expect(texto).toContain('Luis Gómez');

    component.cambiarPestana('entregas');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('A domicilio');
  });

  it('si falla la carga ofrece reintentar', async () => {
    http.expectOne(`${API}/ordenes-servicio`).flush(null, { status: 503, statusText: 'No disponible' });
    http.expectOne(`${API}/entregas`).flush([]);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Reintentar');
  });

  it('«Ver PDF» de una entrega pide cliente, dirección y sucursales y usa los importes del servidor', async () => {
    await responder();
    const abierto = component.verPdfEntrega(component.entregas()[0]);
    http.expectOne(`${API}/clientes/5`).flush({ idCliente: 5, nombre: 'Carlos Ramírez', empresa: null, telefono: '5512345678', correo: null });
    http.expectOne(`${API}/clientes/5/direcciones/8`).flush({ idDireccion: 8, direccion: 'Av. Hidalgo 120', colonia: 'Centro', ciudad: 'Texcoco', cp: '56100', referencias: null, idCliente: 5 });
    http.expectOne(`${API}/sucursales`).flush([{ nombre: 'Sucursal Texcoco' }]);
    await abierto;
    expect(component.datosEntregaPdf).toEqual(expect.objectContaining({ folio: 'TX-0003', telefono: '5512345678', cp: '56100', vendedor: 2 }));
    expect(component.datosEntregaPdf.totales.total).toBe(637.97);
  });
});
