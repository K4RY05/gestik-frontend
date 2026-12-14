import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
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
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 2, nombreUsuario: 'amartinezh', idRol: 3, nombreRol: 'Vendedor' }) } },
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

  it('«Técnicos» marca los asignados, guarda con PUT y vuelve a pedir la lista', async () => {
    await responder();
    const o = component.ordenes().find(x => x.idOrden === 1)!;
    const abierto = component.abrirTecnicos(o);
    http.expectOne(`${API}/empleados`).flush([{ idEmpleado: 3, nombre: 'Luis Gómez' }, { idEmpleado: 7, nombre: 'Pedro Ruiz' }]);
    await abierto;
    expect(component.elegidos()).toEqual([3]);
    component.alternarTecnico(3);
    component.alternarTecnico(7);

    const guardado = component.guardarTecnicos();
    const put = http.expectOne(`${API}/ordenes-servicio/1/tecnicos`);
    expect(put.request.body).toEqual({ idEmpleados: [7] });
    put.flush({ mensaje: 'ok', datos: {} });
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio`).flush([]);
    http.expectOne(`${API}/entregas`).flush([]);
    await guardado;
    expect(component.ordenTecnicos()).toBeNull();
  });

  it('«Cancelar» solo borra tras confirmar, con el folio en el diálogo', async () => {
    await responder();
    component.pedirCancelar('entregas', 3, 'TX-0003');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('¿Cancelar el folio TX-0003?');
    http.expectNone(r => r.method === 'DELETE');

    const hecho = component.confirmarCancelar();
    const del = http.expectOne(`${API}/entregas/3`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio`).flush([]);
    http.expectOne(`${API}/entregas`).flush([]);
    await hecho;
    expect(component.porCancelar()).toBeNull();
  });

  it('«Editar» navega al formulario con el id del folio', async () => {
    await responder();
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.editarOrden(component.ordenes()[0]);
    component.editarEntrega(component.entregas()[0]);
    expect(nav).toHaveBeenCalledWith(['/seller/form', 4]);
    expect(nav).toHaveBeenCalledWith(['/seller/delivery', 3]);
  });

  it('«Historial» abre el historial de la orden y de la entrega de esa fila', async () => {
    await responder();
    const boton = (folio: string) => fixture.nativeElement.querySelector(`[aria-label="Ver el historial del folio ${folio}"]`) as HTMLButtonElement;
    boton('TX-004').click();
    fixture.detectChanges();
    http.expectOne(`${API}/ordenes-servicio/4/historial`).flush([]);
    expect(fixture.nativeElement.textContent).toContain('Historial del folio TX-004');

    component.historialDe.set(null);
    component.cambiarPestana('entregas');
    fixture.detectChanges();
    boton('TX-0003').click();
    fixture.detectChanges();
    http.expectOne(`${API}/entregas/3/historial`).flush([]);
    expect(fixture.nativeElement.textContent).toContain('Historial del folio TX-0003');
  });
});
