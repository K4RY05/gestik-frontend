import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Users } from './users';
import { Sesion } from '../../auth/sesion';

const API = '/api/v1/gestik';
const rol = { idRol: 2, nombreRol: 'Vendedor' };
const sucursal = { idSucursal: 1, nombre: 'Sucursal Texcoco', prefijoFolio: 'TX', folioUltimo: 4 };
const empleado = {
  idEmpleado: 7, nombre: 'Ana Gómez', correo: null, idSucursal: 1, nombreSucursal: 'Sucursal Texcoco',
  idUsuario: 30, nombreUsuario: 'agomez', idRol: 2, nombreRol: 'Vendedor',
};

describe('Users', () => {
  let component: Users;
  let fixture: ComponentFixture<Users>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Users],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Users);
    component = fixture.componentInstance;
  });

  async function responder(activos: object[] = [empleado], inactivos: object[] = []) {
    http.expectOne(`${API}/roles`).flush([rol]);
    http.expectOne(`${API}/sucursales`).flush([sucursal]);
    http.expectOne(`${API}/empleados`).flush(activos);
    http.expectOne(`${API}/empleados/inactivos`).flush(inactivos);
    await fixture.whenStable();
  }

  it('muestra al personal de la API, con el rol anterior de los inactivos', async () => {
    await responder([], [empleado]);
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Ana Gómez');
    expect(texto).toContain('Vendedor');
    expect(texto).toContain('Inactivo');
    expect(component.countActivos).toBe(0);
  });

  it('si la carga falla lo dice y permite reintentar', async () => {
    http.expectOne(`${API}/roles`).flush([rol]);
    http.expectOne(`${API}/sucursales`).flush([sucursal]);
    http.expectOne(`${API}/empleados/inactivos`).flush([]);
    http.expectOne(`${API}/empleados`).flush(null, { status: 504, statusText: 'Timeout' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No pudimos cargar al personal');
    component.cargar();
    await responder();
    expect(component.errorCarga()).toBe(false);
  });

  const tick = () => new Promise(r => setTimeout(r));
  const enviar = () => component.guardar(new Event('submit'));
  const capturar = (datos: object) => Object.assign(component.form, {
    nombre: ' Luis Paz ', correo: '', nombreUsuario: 'lpaz', password: 'secreta123', ...datos,
  });

  const disponible = (nombre: string, libre: boolean) =>
    http.expectOne(`${API}/usuarios/disponible?nombreUsuario=${nombre}`).flush({ disponible: libre });

  it('consulta el usuario, lo crea y crea al empleado ya ligado, en ese orden', async () => {
    await responder([]);
    component.openCreateModal();
    capturar({});
    const guardado = enviar();

    disponible('lpaz', true);
    await tick();
    const cuenta = http.expectOne(`${API}/usuarios`);
    expect(cuenta.request.body).toEqual({ nombreUsuario: 'lpaz', idRol: 2, password: 'secreta123' });
    cuenta.flush({ datos: { idUsuario: 40 } }, { status: 201, statusText: 'Created' });
    await tick();
    const alta = http.expectOne(`${API}/empleados`);
    expect(alta.request.method).toBe('POST');
    expect(alta.request.body).toEqual({ nombre: 'Luis Paz', correo: null, idSucursal: 1, idUsuario: 40 });
    alta.flush({}, { status: 201, statusText: 'Created' });
    await tick();
    await responder();
    await guardado;
    expect(component.isModalOpen).toBe(false);
    expect(component.form.password).toBe('');
  });

  it('si el usuario no está disponible no crea nada y deja el formulario abierto', async () => {
    await responder([]);
    component.openCreateModal();
    capturar({});
    const guardado = enviar();
    disponible('lpaz', false);
    await guardado;
    http.expectNone(`${API}/usuarios`);
    http.expectNone(`${API}/empleados`);
    expect(component.isModalOpen).toBe(true);
    expect(component.usuarioOcupado()).toBe('lpaz');
  });

  it('si el empleado se rechaza, da de baja al usuario recién creado', async () => {
    await responder([]);
    component.openCreateModal();
    capturar({});
    const guardado = enviar();
    disponible('lpaz', true);
    await tick();
    http.expectOne(`${API}/usuarios`).flush({ datos: { idUsuario: 40 } }, { status: 201, statusText: 'Created' });
    await tick();
    http.expectOne(`${API}/empleados`).flush({ mensaje: 'Sucursal inactiva' }, { status: 400, statusText: 'Bad Request' });
    await tick();
    const baja = http.expectOne(`${API}/usuarios/40`);
    expect(baja.request.method).toBe('DELETE');
    baja.flush(null, { status: 204, statusText: 'No Content' });
    await guardado;
    expect(component.isModalOpen).toBe(true);
  });

  it('al editar con otro nombre de usuario primero consulta si está libre', async () => {
    await responder();
    component.openEditModal(component.empleados()[0]);
    component.form.nombreUsuario = 'agomez2';
    const guardado = enviar();
    disponible('agomez2', false);
    await guardado;
    http.expectNone(`${API}/usuarios/30`);
    expect(component.isModalOpen).toBe(true);
  });

  it('al editar con la contraseña en blanco no la envía', async () => {
    await responder();
    component.openEditModal(component.empleados()[0]);
    const guardado = enviar();
    const cuenta = http.expectOne(`${API}/usuarios/30`);
    expect(cuenta.request.method).toBe('PUT');
    expect(cuenta.request.body).toEqual({ nombreUsuario: 'agomez', idRol: 2 });
    cuenta.flush({});
    await tick();
    const emp = http.expectOne(`${API}/empleados/7`);
    expect(emp.request.body).toEqual({ nombre: 'Ana Gómez', correo: null, idSucursal: 1, idUsuario: 30 });
    emp.flush({});
    await tick();
    await responder();
    await guardado;
  });

  it('no envía un usuario con acento, una contraseña de 7 caracteres ni un correo inválido', async () => {
    await responder();
    component.openCreateModal();
    for (const datos of [{ nombreUsuario: 'josé' }, { password: '1234567' }, { correo: 'ana@' }]) {
      capturar(datos);
      await enviar();
    }
    http.expectNone(`${API}/empleados`);
    http.expectNone(`${API}/usuarios`);
  });

  it('activa a un inactivo y desactiva a un activo', async () => {
    await responder([], [empleado]);
    const activar = component.toggleEstado(component.empleados()[0]);
    const patch = http.expectOne(`${API}/empleados/7/reactivar`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({});
    await tick();
    await responder();
    await activar;
    expect(component.countActivos).toBe(1);

    const desactivar = component.toggleEstado(component.empleados()[0]);
    const baja = http.expectOne(`${API}/empleados/7`);
    expect(baja.request.method).toBe('DELETE');
    baja.flush(null, { status: 204, statusText: 'No Content' });
    await tick();
    await responder([], [empleado]);
    await desactivar;
    expect(component.countActivos).toBe(0);
  });

  it('el administrador no puede desactivarse a sí mismo', async () => {
    vi.spyOn(TestBed.inject(Sesion), 'usuario').mockReturnValue(
      { idUsuario: 30, nombreUsuario: 'agomez', idRol: 1, nombreRol: 'Administrador' });
    await responder();
    expect(component.esPropio(component.empleados()[0])).toBe(true);
    await component.toggleEstado(component.empleados()[0]);
    http.expectNone(`${API}/empleados/7`);
  });
});
