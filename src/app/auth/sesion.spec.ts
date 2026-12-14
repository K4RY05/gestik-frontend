import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Sesion, guardSesion, interceptorSesion, mensajeError } from './sesion';

describe('Sesión', () => {
  let sesion: Sesion;
  let api: HttpTestingController;
  let http: HttpClient;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([interceptorSesion])),
        provideHttpClientTesting(),
      ],
    });
    sesion = TestBed.inject(Sesion);
    api = TestBed.inject(HttpTestingController);
    http = TestBed.inject(HttpClient);
  });

  afterEach(() => api.verify());

  async function entrar(nombreRol: string, empleados: unknown = [{ idUsuario: 1, nombreSucursal: 'Sucursal Texcoco' }]) {
    const ruta = sesion.entrar('ana', 'clave-ñ');
    api.expectOne('/api/v1/gestik/auth/me').flush({ idUsuario: 1, nombreUsuario: 'ana', idRol: 1, nombreRol });
    if (nombreRol !== 'Otro') {
      const req = await vi.waitFor(() => api.expectOne('/api/v1/gestik/empleados'));
      expect(req.request.headers.has('Authorization')).toBe(true);
      if (empleados === 'falla') req.flush({}, { status: 500, statusText: 'Error' });
      else req.flush(empleados as object[]);
    }
    return ruta;
  }

  const guard = (roles: string[]) =>
    TestBed.runInInjectionContext(() =>
      guardSesion({ data: { roles } } as unknown as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  it('guarda la sesión y devuelve la pantalla del rol, sin la contraseña en claro', async () => {
    expect(await entrar('Vendedor')).toBe('/seller/main');
    expect(sesion.usuario()?.nombreUsuario).toBe('ana');
    expect(sessionStorage.getItem('gestik.sesion')).not.toContain('clave');
    const base64 = sesion.cabecera()!.replace('Basic ', '');
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe('ana:clave-ñ');
  });

  it('guarda la sucursal del empleado del usuario', async () => {
    await entrar('Vendedor');
    expect(sesion.sucursal()).toBe('Sucursal Texcoco');
  });

  it('entra sin sucursal si el usuario no tiene empleado o la consulta falla', async () => {
    expect(await entrar('Administrador', [{ idUsuario: 7, nombreSucursal: 'Otra' }])).toBe('/admin/main');
    expect(sesion.sucursal()).toBeNull();
    expect(await entrar('Vendedor', 'falla')).toBe('/seller/main');
    expect(sesion.sucursal()).toBeNull();
  });

  it('no abre sesión para un rol sin pantalla', async () => {
    expect(await entrar('Otro')).toBeNull();
    expect(sesion.usuario()).toBeNull();
  });

  it('agrega la credencial solo a la API', async () => {
    await entrar('Vendedor');
    http.get('/api/v1/gestik/clientes').subscribe();
    http.get('https://otro.example/api/x').subscribe();
    expect(api.expectOne('/api/v1/gestik/clientes').request.headers.get('Authorization')).toBe(sesion.cabecera());
    expect(api.expectOne('https://otro.example/api/x').request.headers.has('Authorization')).toBe(false);
  });

  it('cierra la sesión con un 401 y la conserva con un 403', async () => {
    await entrar('Vendedor');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fallar = (status: number) => {
      http.get('/api/x').subscribe({ error: () => {} });
      api.expectOne('/api/x').flush({}, { status, statusText: 'Error' });
    };
    fallar(403);
    expect(sesion.usuario()).not.toBeNull();
    fallar(401);
    expect(sesion.usuario()).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/login');
  });

  it('protege las rutas por sesión y rol', async () => {
    expect(String(guard(['Administrador']))).toBe('/login');
    await entrar('Vendedor');
    expect(guard(['Vendedor', 'Administrador'])).toBe(true);
    expect(String(guard(['Administrador']))).toBe('/seller/main');
  });

  it('no muestra mensajes técnicos', () => {
    const de = (status: number, mensaje: string) => mensajeError({ status, error: { mensaje } });
    expect(de(409, 'La operación viola una restricción de la base de datos')).toContain('Ya existe');
    expect(de(500, 'Error al acceder a la base de datos')).not.toContain('base de datos');
    expect(de(400, 'La categoría 9 no existe o está inactiva')).toBe('La categoría 9 no existe o está inactiva');
  });

  it('avisa que el servidor está arrancando', () => {
    expect(mensajeError({ status: 504 })).toContain('arrancando');
    expect(mensajeError({ status: 401, error: { mensaje: 'Credenciales incorrectas' } })).toBe('Credenciales incorrectas');
  });
});
