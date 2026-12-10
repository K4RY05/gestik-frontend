import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Users } from './users';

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
});
