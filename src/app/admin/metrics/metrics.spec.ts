import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Metrics } from './metrics';
import { entregaApi, ordenApi } from './folios.spec';
import { hoyISO } from '../../shared/ui/fechas';

const API = '/api/v1/gestik';
const hoy = hoyISO();

describe('Metrics', () => {
  let component: Metrics;
  let fixture: ComponentFixture<Metrics>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Metrics],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Metrics);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function responder() {
    http.expectOne(`${API}/ordenes-servicio`).flush([
      // Instalación pasada, sin comprobante y con técnico
      ordenApi(1, { fechaCreacion: hoy, fechaInstalacion: '2000-01-01' }),
      // Próxima y sin técnico
      ordenApi(2, { fechaCreacion: hoy, fechaInstalacion: '2999-01-01', tecnicos: [], saldo: 0 }),
    ]);
    http.expectOne(`${API}/entregas`).flush([entregaApi(3, { fecha: hoy, folio: 'PL-003' })]);
    http.expectOne(`${API}/ordenes-servicio/canceladas`).flush([ordenApi(4, { fechaCreacion: hoy, estatus: 'Cancelada', total: 9999 })]);
    http.expectOne(`${API}/entregas/canceladas`).flush([]);
    http.expectOne(`${API}/sucursales`).flush([
      { idSucursal: 1, nombre: 'Sucursal Texcoco', prefijoFolio: 'TX' }, { idSucursal: 2, nombre: 'Sucursal Plutarco', prefijoFolio: 'PL' },
    ]);
    http.expectOne(`${API}/productos`).flush([{ idProducto: 7, nombre: 'Cable HDMI', nombreCategoria: 'Cables' }]);
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
  }

  it('calcula los indicadores con los folios de la API y deja los cancelados aparte', async () => {
    expect(fixture.nativeElement.textContent).toContain('Cargando métricas…');
    await responder();
    const k = component.kpis();
    expect(k.folios).toBe(4);
    expect(k.ingresos).toBe(1160 + 1160 + 580); // sin la cancelada de 9,999
    expect(k.cancelados).toBe(1);
    expect(k.completados).toBe(1);
    expect(k.saldo).toBe(1160);
    expect(k.sinComprobante).toBe(1);
    expect(k.sinTecnico).toBe(1);
    expect(component.estatusDona().segs.map(s => s.valor)).toEqual([1, 2, 1]);
    expect(component.categoriaDona().segs.map(s => s.label)).toEqual(['Cables', 'Otros']);
    expect(component.canceladasFilas().map(f => f.folio)).toEqual(['TX-004']);
    expect(component.sinComprobanteFilas().map(f => f.folio)).toEqual(['TX-001']);
  });

  it('filtra por sucursal (prefijo del folio) y por periodo (fecha de creación)', async () => {
    await responder();
    component.sucursal.set('Sucursal Plutarco');
    expect(component.kpis().folios).toBe(1);
    component.sucursal.set('todas');
    component.periodo.set(7);
    expect(component.kpis().folios).toBe(4);
  });

  it('si falla la API muestra «Reintentar» y no dibuja datos', async () => {
    http.expectOne(`${API}/ordenes-servicio`).flush(null, { status: 500, statusText: 'Error' });
    http.match(() => true).forEach(r => r.flush([]));
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('No se pudieron cargar las métricas.');
    expect(texto).not.toContain('Requieren atención');
    expect(texto).not.toContain('folios en');
    expect(component.kpis().folios).toBe(0);
  });
});
