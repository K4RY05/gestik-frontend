import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { fechaClara } from '../../shared/ui/fecha-clara';
import { statusTone } from '../../shared/ui/status';
import { hoyISO } from '../../shared/ui/fechas';
import { OrdenServicio } from '../../shared/pdf-templates/form-seller-pdf/orden-pdf';
import { EntregaApi } from '../../shared/pdf-templates/delivery-pdf/entrega-pdf';
import { Estatus, Folio, Producto, Sucursal, aFolios } from './folios';

const API = '/api/v1/gestik';

/** Lo que el dashboard necesita de la API, ya unido. */
export interface DatosDashboard { folios: Folio[]; productos: Producto[]; sucursales: Sucursal[]; }

/* Tipos de apoyo para las gráficas */
interface Barra { label: string; valor: number; pct: number; texto: string; }
interface Segmento { label: string; valor: number; pct: number; dash: number; offset: number; color: string; }
interface Dona { segs: Segmento[]; total: number; }

/* =========================================================
 *  Utilidades de fecha (todo en cadenas YYYY-MM-DD)
 * ========================================================= */
const sumarDias = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return hoyISO(d);
};

const lunesDe = (iso: string) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return hoyISO(d);
};


/* =========================================================
 *  Componente
 * ========================================================= */
@Component({
  imports: [NgTemplateOutlet, Navbar, Footer],
  selector: 'app-metrics',
  styleUrl: './metrics.css',
  templateUrl: './metrics.html',
})
export class Metrics implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  goToUser() {
    this.router.navigate(['/admin/users']);
  }
  goToProducts() {
    this.router.navigate(['/admin/products']);
  }

  /** «Hoy» del navegador en AAAA-MM-DD; las fechas de la API se comparan como texto (RN-08-03). */
  readonly hoy = hoyISO();

  /** Fuente única de datos: todo el dashboard se recalcula a partir de aquí. */
  readonly datos = signal<DatosDashboard>({ folios: [], productos: [], sucursales: [] });
  readonly cargando = signal(true);
  readonly error = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  /** RF-08-01: los seis recursos a la vez; si falla uno, no se dibuja nada a medias. */
  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(false);
    const get = <T>(ruta: string) => firstValueFrom(this.http.get<T>(`${API}/${ruta}`));
    try {
      const [ordenes, entregas, ordenesC, entregasC, sucursales, productos] = await Promise.all([
        get<OrdenServicio[]>('ordenes-servicio'), get<EntregaApi[]>('entregas'),
        get<OrdenServicio[]>('ordenes-servicio/canceladas'), get<EntregaApi[]>('entregas/canceladas'),
        get<Sucursal[]>('sucursales'), get<Producto[]>('productos'),
      ]);
      this.datos.set({ folios: aFolios([...ordenes, ...ordenesC], [...entregas, ...entregasC], sucursales), productos, sucursales });
    } catch {
      this.error.set(true); // El interceptor ya avisó
    } finally {
      this.cargando.set(false);
    }
  }

  /* ---- Filtros ---- */
  readonly periodos = [
    { dias: 7, texto: '7 días' },
    { dias: 30, texto: '30 días' },
    { dias: 90, texto: '90 días' },
    { dias: 0, texto: 'Todo' },
  ];
  readonly periodo = signal(90);
  readonly sucursal = signal('todas');

  readonly etiquetaPeriodo = computed(() =>
    this.periodo() === 0 ? 'todo el historial' : `los últimos ${this.periodo()} días`);

  /* ---- Constantes de gráficas ---- */
  readonly paleta = ['#023373', '#f97316', '#4f7cac', '#94a3b8', '#fdba74', '#1e3a5f'];
  readonly tono = statusTone;
  readonly RADIO = 70;
  readonly CIRC = 2 * Math.PI * this.RADIO;
  // Mismos tonos que las etiquetas de estado (.ui-status): verde, ámbar y rojo
  private readonly estatusColor: Record<Estatus, string> = { Completada: '#15803d', Pendiente: '#b45309', Cancelada: '#b91c1c' };

  private readonly categoriaDe = computed(() => new Map(this.datos().productos.map(p => [p.idProducto, p.nombreCategoria])));
  readonly sucursales = computed(() => this.datos().sucursales.map(s => s.nombre));

  /* ---- Folios filtrados por periodo (fecha de creación) y sucursal (prefijo del folio) ---- */
  readonly folios = computed(() => {
    const dias = this.periodo();
    const suc = this.sucursal();
    const corte = dias ? sumarDias(this.hoy, -(dias - 1)) : '';
    return this.datos().folios.filter(f => f.fecha >= corte && (suc === 'todas' || f.sucursal === suc));
  });
  /** RN-08-01: importes, productos y rankings solo con folios no cancelados. */
  private readonly validos = computed(() => this.folios().filter(f => f.estatus !== 'Cancelada'));
  private readonly lineas = computed(() => this.validos().flatMap(f => f.lineas));

  /* ---- Alertas operativas ---- */
  readonly canceladas = computed(() => this.folios().filter(f => f.estatus === 'Cancelada'));
  readonly sinTecnico = computed(() =>
    this.folios().filter(f => f.tipo === 'servicio' && f.estatus === 'Pendiente' && !f.tecnicos.length));
  /** S3: órdenes pendientes cuya instalación ya pasó. */
  readonly sinComprobante = computed(() =>
    this.folios().filter(f => f.tipo === 'servicio' && f.estatus === 'Pendiente' && f.fechaTrabajo < this.hoy));
  readonly porCobrar = computed(() => this.validos().filter(f => f.saldo > 0));

  /** Folios por medio de contacto, del más usado al menos usado. */
  readonly medios = computed(() => {
    const fs = this.folios();
    return this.contar(fs, f => f.medio)
      .map(c => ({ medio: c.label, n: c.valor, pct: fs.length ? Math.round((c.valor / fs.length) * 100) : 0 }));
  });

  /* ---- KPIs ---- */
  readonly kpis = computed(() => {
    const fs = this.folios();
    const validos = this.validos();
    const ingresos = validos.reduce((s, f) => s + f.total, 0);
    const cancel = this.canceladas().length;
    return {
      folios: fs.length,
      ingresos,
      ticket: validos.length ? ingresos / validos.length : 0,
      saldo: this.porCobrar().reduce((s, f) => s + f.saldo, 0),
      porCobrar: this.porCobrar().length,
      cancelados: cancel,
      tasaCancel: fs.length ? (cancel / fs.length) * 100 : 0,
      sinComprobante: this.sinComprobante().length,
      sinTecnico: this.sinTecnico().length,
      completados: fs.filter(f => f.estatus === 'Completada').length,
      clientes: new Set(fs.map(f => f.idCliente)).size,
      unidades: this.lineas().reduce((s, l) => s + l.cantidad, 0),
    };
  });

  /* ---- Folios por sucursal ---- */
  readonly porSucursal = computed(() => {
    const m = new Map<string, { folios: number; cancel: number; ingresos: number }>();
    const visibles = this.sucursal() === 'todas' ? this.sucursales() : [this.sucursal()];
    visibles.forEach(s => m.set(s, { folios: 0, cancel: 0, ingresos: 0 }));
    for (const f of this.folios()) {
      const r = m.get(f.sucursal) ?? { folios: 0, cancel: 0, ingresos: 0 };
      r.folios++;
      if (f.estatus === 'Cancelada') r.cancel++; else r.ingresos += f.total;
      m.set(f.sucursal, r);
    }
    const filas = [...m].map(([sucursal, r]) => ({ sucursal, ...r })).sort((a, b) => b.folios - a.folios);
    const max = Math.max(1, ...filas.map(f => f.folios));
    return filas.map(f => ({
      ...f,
      pct: (f.folios / max) * 100,
      pctCancel: f.folios ? (f.cancel / f.folios) * 100 : 0,
      ingresosTxt: this.dinero(f.ingresos),
    }));
  });

  /* ---- Rankings ---- */
  readonly vendedores = computed(() =>
    this.barras(this.contar(this.validos(), f => f.vendedor), n => `${n} folios`));

  readonly tecnicos = computed(() =>
    this.barras(this.contar(this.validos().flatMap(f => f.tecnicos), t => t), n => `${n} órdenes`));

  readonly productosTop = computed(() =>
    this.barras(this.contar(this.lineas(), l => l.descripcion, l => l.cantidad), n => `${n} uds`));

  readonly productosIngreso = computed(() =>
    this.barras(this.contar(this.lineas(), l => l.descripcion, l => l.cantidad * l.precioUnitario), n => this.dinero(n), 6));

  /** Las entregas en sucursal no tienen dirección y no cuentan. */
  readonly ciudadesTop = computed(() =>
    this.barras(this.contar(this.validos().filter(f => f.ciudad), f => f.ciudad!), n => `${n} folios`, 6));

  /* ---- Donas ---- */
  readonly estatusDona = computed(() => {
    const orden: Estatus[] = ['Completada', 'Pendiente', 'Cancelada'];
    const fs = this.folios();
    return this.dona(orden.map(e => ({ label: e, valor: fs.filter(f => f.estatus === e).length })),
      orden.map(e => this.estatusColor[e]));
  });

  /** Filas sin producto o con producto dado de baja cuentan como «Otros». */
  readonly categoriaDona = computed(() =>
    this.dona(this.contar(this.lineas(), l => this.categoriaDe().get(l.idProducto ?? -1) ?? 'Otros',
      l => l.cantidad * l.precioUnitario)));

  readonly metodoDona = computed(() =>
    this.dona(this.contar(this.validos(), f => f.metodo, f => f.total)));

  readonly medioDona = computed(() =>
    this.dona(this.medios().map(m => ({ label: m.medio, valor: m.n }))));

  /* ---- Tendencia (diaria hasta 30 días, semanal después) ---- */
  readonly tendencia = computed(() => {
    const W = 640, H = 220, PX = 40, PY = 22;
    const hoy = this.hoy;
    const dias = this.periodo();
    const fs = this.folios();
    const semanal = dias === 0 || dias > 30;
    const minFecha = fs.length ? fs.reduce((m, f) => (f.fecha < m ? f.fecha : m), hoy) : hoy;
    const inicio = dias ? sumarDias(hoy, -(dias - 1)) : minFecha;

    // Servicios y entregas por día o por semana: se comparan en la misma escala
    const conteo = { servicio: new Map<string, number>(), entrega: new Map<string, number>() };
    for (const f of fs) {
      const k = semanal ? lunesDe(f.fecha) : f.fecha;
      const m = conteo[f.tipo];
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    const claves: string[] = [];
    for (let c = semanal ? lunesDe(inicio) : inicio; c <= hoy; c = sumarDias(c, semanal ? 7 : 1)) claves.push(c);

    const vs = claves.map(k => conteo.servicio.get(k) ?? 0);
    const ve = claves.map(k => conteo.entrega.get(k) ?? 0);
    const max = Math.max(1, ...vs, ...ve);
    const n = claves.length;
    const x = (i: number) => (n === 1 ? W / 2 : PX + (i * (W - PX * 2)) / (n - 1));
    const y = (v: number) => H - PY - (v / max) * (H - PY * 2);
    const serie = (vals: number[], nombre: string) => {
      const puntos = vals.map((v, i) => ({ x: x(i), y: y(v), valor: v, label: `${fechaClara(claves[i], false)}: ${v} ${nombre}` }));
      return { puntos, linea: puntos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') };
    };
    const grid = [0, 0.5, 1].map(f => ({ y: H - PY - f * (H - PY * 2), label: Math.round(max * f) }));
    const paso = Math.max(1, Math.ceil(n / 7));
    return {
      W, H, PX, grid, semanal,
      servicios: serie(vs, 'servicios'),
      entregas: serie(ve, 'entregas'),
      totServicios: vs.reduce((a, b) => a + b, 0),
      totEntregas: ve.reduce((a, b) => a + b, 0),
      etiquetas: claves.map((k, i) => ({ x: x(i), label: fechaClara(k, false) })).filter((_, i) => i % paso === 0 || i === n - 1),
    };
  });

  /* ---- Tablas (las 6 más recientes) ---- */
  /** Por fecha de creación: la API no guarda la fecha de cancelación. */
  readonly canceladasFilas = computed(() => this.filas(this.canceladas(), f => f.fecha));
  readonly sinComprobanteFilas = computed(() => this.filas(this.sinComprobante(), f => f.fechaTrabajo));

  /* =========================================================
   *  Helpers
   * ========================================================= */
  dinero(n: number) {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n);
  }

  private filas(fs: Folio[], fecha: (f: Folio) => string) {
    return [...fs]
      .sort((a, b) => fecha(b).localeCompare(fecha(a)))
      .slice(0, 6)
      .map(f => ({ folio: f.folio, fecha: fechaClara(fecha(f)), vendedor: f.vendedor, sucursal: f.sucursal, total: this.dinero(f.total) }));
  }

  private contar<T>(items: T[], clave: (x: T) => string, valor: (x: T) => number = () => 1) {
    const m = new Map<string, number>();
    for (const it of items) {
      const k = clave(it);
      m.set(k, (m.get(k) ?? 0) + valor(it));
    }
    return [...m].map(([label, valor]) => ({ label, valor })).sort((a, b) => b.valor - a.valor);
  }

  private barras(items: { label: string; valor: number }[], fmt: (n: number) => string = n => String(n), max = 8): Barra[] {
    const top = items.slice(0, max);
    const m = Math.max(1, ...top.map(i => i.valor));
    return top.map(i => ({ label: i.label, valor: i.valor, pct: (i.valor / m) * 100, texto: fmt(i.valor) }));
  }

  private dona(items: { label: string; valor: number }[], colores = this.paleta): Dona {
    const total = items.reduce((s, i) => s + i.valor, 0);
    let acumulado = 0;
    const segs = items.map((it, i): Segmento => {
      const frac = total ? it.valor / total : 0;
      const seg: Segmento = {
        label: it.label, valor: it.valor, pct: frac * 100,
        dash: frac * this.CIRC, offset: acumulado, color: colores[i % colores.length],
      };
      acumulado += seg.dash;
      return seg;
    });
    return { segs, total };
  }
}
