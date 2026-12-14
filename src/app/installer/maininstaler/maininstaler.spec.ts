import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Maininstaler, coloniaYCiudad, estadoPorFecha, problemaArchivo } from './maininstaler';
import { Sesion } from '../../auth/sesion';

const API = '/api/v1/gestik';

const orden = (id: number, fecha: string, tecnicos: number[]) => ({
  idOrden: id, folio: `TX-00${id}`, fechaCreacion: '2026-12-01', fechaInstalacion: fecha, horaInstalacion: '10:00',
  observaciones: null, ivaServicioTasa: 0.16, ivaMaterialTasa: 0, subtotal: 1000, iva: 160, total: 1160,
  anticipo: 0, saldo: 1160, idCliente: 5, nombreCliente: 'Carlos Ramírez', idDireccion: 8,
  direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100', idMedioContacto: 1, medioContacto: 'WhatsApp',
  idEmpleado: 2, nombreEmpleado: 'Ana Martínez', idEstatusPago: 3, estatusPago: 'Sin pagar', idMetodo: 1,
  metodoPago: 'Efectivo', idDisponibilidad: null, disponibilidad: null, pantallas: [], materiales: [], soportes: [],
  tecnicos: tecnicos.map(t => ({ idEmpleado: t, nombre: `Técnico ${t}` })),
});

describe('Maininstaler', () => {
  let component: Maininstaler;
  let fixture: ComponentFixture<Maininstaler>;
  let http: HttpTestingController;
  let rol = 'Técnico';

  async function crear() {
    await TestBed.configureTestingModule({
      imports: [Maininstaler],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: Sesion, useValue: { sucursal: () => null, usuario: () => ({ idUsuario: 7, nombreUsuario: 'lgomez', idRol: 2, nombreRol: rol }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Maininstaler);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  async function responder(empleados = [{ idEmpleado: 3, nombre: 'Luis Gómez', idUsuario: 7 }]) {
    http.expectOne(`${API}/ordenes-servicio`).flush([
      orden(1, '2000-01-01', [3]), orden(2, '2999-01-01', [3, 4]), orden(3, '2999-01-01', [4]),
    ]);
    http.expectOne(`${API}/empleados`).flush(empleados);
    await new Promise(r => setTimeout(r));
  }

  it('un técnico ve solo sus órdenes, las próximas primero, y cuenta las que no tienen comprobante', async () => {
    rol = 'Técnico';
    await crear();
    await responder();
    expect(component.ordenes().map(o => o.idOrden)).toEqual([2, 1]);
    http.expectOne(`${API}/ordenes-servicio/2/archivos`).flush([]);
    http.expectOne(`${API}/ordenes-servicio/1/archivos`).flush([{ idArchivo: 9, nombreOriginal: 'ticket.jpg', tipoMime: 'image/jpeg', tamanoBytes: 2048, fechaSubida: '2026-12-01T10:00:00', idEmpleado: 3, nombreEmpleado: 'Luis Gómez' }]);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
    expect(component.sinComprobante()).toBe(1);
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Con comprobante');
    expect(texto).toContain('Sin comprobante');
    expect(texto).toContain('Centro, Texcoco');
  });

  it('el administrador ve todas; un usuario sin empleado recibe el aviso', async () => {
    rol = 'Administrador';
    await crear();
    await responder([]);
    expect(component.ordenes().length).toBe(3);
    expect(component.sinEmpleado()).toBe(false);
  });

  it('sin empleado ligado, un técnico no ve órdenes', async () => {
    rol = 'Técnico';
    await crear();
    await responder([]);
    expect(component.sinEmpleado()).toBe(true);
    expect(component.ordenes().length).toBe(0);
  });

  it('sube el comprobante con el empleado del técnico y vuelve a listar', async () => {
    rol = 'Técnico';
    await crear();
    await responder();
    http.match(r => r.url.endsWith('/archivos')).forEach(r => r.flush([]));
    await new Promise(r => setTimeout(r));
    component.abrirComprobantes(component.ordenes()[0]);
    const foto = new File(['x'], 'ticket.jpg', { type: 'image/jpeg' });
    component.alElegirArchivo({ target: { files: [foto] } } as unknown as Event);

    const hecho = component.subir();
    const post = http.expectOne(`${API}/ordenes-servicio/2/archivos`);
    const cuerpo = post.request.body as FormData;
    expect(cuerpo.get('archivo')).toBe(foto);
    expect(cuerpo.get('idEmpleado')).toBe('3');
    post.flush({ mensaje: 'ok', datos: {} });
    await new Promise(r => setTimeout(r));
    http.expectOne(`${API}/ordenes-servicio/2/archivos`).flush([]);
    await hecho;
  });

  it('un archivo de otro tipo o de más de 5 MB no se envía', async () => {
    rol = 'Técnico';
    await crear();
    await responder();
    http.match(r => r.url.endsWith('/archivos')).forEach(r => r.flush([]));
    component.abrirComprobantes(component.ordenes()[0]);
    component.alElegirArchivo({ target: { files: [new File(['x'], 'notas.txt', { type: 'text/plain' })] } } as unknown as Event);
    expect(component.problema()).toContain('JPEG');
    await component.subir();
    http.expectNone(r => r.method === 'POST');
  });

  it('«Historial» abre el historial de la orden de esa fila', async () => {
    rol = 'Técnico';
    await crear();
    await responder();
    http.match(r => r.url.endsWith('/archivos')).forEach(r => r.flush([]));
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-label="Ver el historial del folio TX-002"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectOne(`${API}/ordenes-servicio/2/historial`).flush([]);
    expect(fixture.nativeElement.textContent).toContain('Historial del folio TX-002');
  });
});

describe('ayudas del panel del instalador', () => {
  it('estado por fecha', () => {
    expect(estadoPorFecha('2026-12-10', '2026-12-10')).toBe('Hoy');
    expect(estadoPorFecha('2026-12-11', '2026-12-10')).toBe('Próxima');
    expect(estadoPorFecha('2026-12-09', '2026-12-10')).toBe('Pasada');
  });

  it('colonia y ciudad del texto de la API, aunque la calle lleve comas', () => {
    expect(coloniaYCiudad('Calle 5, Mz 3, Col. Centro, Texcoco, C.P. 56100')).toBe('Centro, Texcoco');
  });

  it('valida tipo y tamaño', () => {
    expect(problemaArchivo(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBeNull();
    const grande = new File(['x'], 'g.png', { type: 'image/png' });
    Object.defineProperty(grande, 'size', { value: 5 * 1024 * 1024 + 1 });
    expect(problemaArchivo(grande)).toContain('5 MB');
  });
});
