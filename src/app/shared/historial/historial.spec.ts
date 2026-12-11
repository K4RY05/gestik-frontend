import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HistorialFolio, fechaHora } from './historial';

const URL = '/api/v1/gestik/entregas/501/historial';

describe('HistorialFolio', () => {
  let fixture: ComponentFixture<HistorialFolio>;
  let http: HttpTestingController;
  let texto: () => string;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistorialFolio],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HistorialFolio);
    Object.assign(fixture.componentInstance, { ruta: 'entregas', id: 501, folio: 'TX-0018' });
    fixture.detectChanges();
    texto = () => fixture.nativeElement.textContent as string;
  });

  async function responder(cuerpo: object | null, opciones?: { status: number; statusText: string }) {
    http.expectOne(URL).flush(cuerpo, opciones);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
  }

  it('muestra la fecha y la hora tal cual llegan, sin cambiar de zona', () => {
    expect(fechaHora('2026-12-10T17:51:21.84768')).toBe('10 dic 2026 · 17:51');
  });

  it('pinta las entradas en el orden de la API, con renglones y «—» para los vacíos', async () => {
    expect(texto()).toContain('Cargando…');
    await responder([
      { idHistorial: 2, fecha: '2026-12-10T18:05:00', accion: 'Edición', nombreUsuario: 'amartinezh', nombreEmpleado: 'Ana Martínez',
        cambios: [{ campo: 'Productos', antes: '1 × Soporte\n2 × Cable', despues: null }] },
      { idHistorial: 1, fecha: '2026-12-10T17:51:21.8', accion: 'Creación', nombreUsuario: 'amartinezh', nombreEmpleado: null, cambios: [] },
    ]);
    const entradas = fixture.nativeElement.querySelectorAll('.entrada');
    expect(entradas.length).toBe(2);
    expect(entradas[0].textContent).toContain('Edición');
    expect(entradas[0].textContent).toContain('18:05 · amartinezh (Ana Martínez)');
    const celdas = entradas[0].querySelectorAll('td');
    expect(celdas[0].textContent).toBe('1 × Soporte\n2 × Cable');
    expect(celdas[1].textContent).toBe('—');
    expect(entradas[1].querySelector('table')).toBeNull();
  });

  it('avisa cuando el folio no tiene cambios registrados', async () => {
    await responder([]);
    expect(texto()).toContain('Este folio no tiene cambios registrados');
  });

  it('avisa si el folio no existe o se canceló', async () => {
    await responder(null, { status: 404, statusText: 'Not Found' });
    expect(texto()).toContain('ya no existe o fue cancelado');
    expect(texto()).not.toContain('Reintentar');
  });

  it('ante otro error ofrece «Reintentar», que vuelve a pedir el historial', async () => {
    await responder(null, { status: 500, statusText: 'Error' });
    const reintentar = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent?.includes('Reintentar'));
    reintentar.click();
    await responder([]);
    expect(texto()).toContain('no tiene cambios registrados');
  });

  it('Escape cierra el diálogo', async () => {
    await responder([]);
    let cerrado = false;
    fixture.componentInstance.cerrar.subscribe(() => (cerrado = true));
    fixture.nativeElement.querySelector('.modal-backdrop').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(cerrado).toBe(true);
  });

  it('al cerrarse devuelve el foco al elemento que lo abrió', () => {
    const boton = document.createElement('button');
    document.body.appendChild(boton);
    boton.focus();
    const otro = TestBed.createComponent(HistorialFolio);
    Object.assign(otro.componentInstance, { ruta: 'entregas', id: 501, folio: 'TX-0018' });
    otro.detectChanges();
    http.match(URL).forEach(r => r.flush([]));
    boton.blur();
    otro.destroy();
    expect(document.activeElement).toBe(boton);
    boton.remove();
  });
});
