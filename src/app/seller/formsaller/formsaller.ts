import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators,
  AbstractControl, ValidationErrors, ValidatorFn
} from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { fechaDesdeHoy } from '../../shared/ui/fechas';
import { firstValueFrom } from 'rxjs';
import { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { mensajeAmable } from '../../shared/ui/mensajes';
import { Sesion } from '../../auth/sesion';
import { ClienteDireccion, controlesClienteDireccion } from '../cliente-direccion';
import type { Cliente, Direccion } from '../cliente-direccion';
import { OrdenServicio, ordenAPdf } from '../../shared/pdf-templates/form-seller-pdf/orden-pdf';

type Seccion = 'orden' | 'cliente' | 'conceptos' | 'cierre';

interface Pendiente {
  label: string;
  seccion: Seccion;
  id: string; // id del elemento HTML al que se salta
}

interface Totales {
  subtotal: number;
  iva: number;
  total: number;
  anticipo: number;
  saldo: number;
}

export interface Empleado { idEmpleado: number; nombre: string; idSucursal: number | null; idUsuario: number | null; }
export interface MedioContacto { idMedioContacto: number; nombre: string; }
export interface MetodoPago { idMetodo: number; tipo: string; }
export interface EstatusPago { idEstatusPago: number; nombre: string; }
export interface Disponibilidad { idDisponibilidad: number; nombre: string; }
export interface Producto { idProducto: number; nombre: string; precio: number; }
interface Sucursal { idSucursal: number; prefijoFolio: string; }

const API = '/api/v1/gestik';
const TASA_IVA = 0.16;

const n = (v: unknown): number => Number(v) || 0;
// Half-up a centavos, como ROUND de PostgreSQL (EPSILON evita que 1.005 quede en 1.00)
const redondear = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;
const vacio = (v: unknown): boolean => v === null || v === undefined || v === '';
const FILAS_INICIALES = 2;

interface Respuesta<T> { mensaje: string; datos: T; }

// ==========================================
// CÁLCULO DE TOTALES
// ==========================================

/**
 * Estimado con la fórmula del trigger recalcular_orden_servicio: IVA de cada sección redondeado
 * por separado y soportes sin IVA. ivaServicio e ivaMaterial son tasas (0.16 o 0).
 */
export function calcularTotales(v: any): Totales {
  const suma = (filas: any[], f: (r: any) => number) => (filas ?? []).reduce((s, r) => s + f(r ?? {}), 0);

  const baseServicio = suma(v?.datosServicio, r => n(r.muroFirme) + n(r.plafonFalso) + n(r.techo) + n(r.desmontaje));
  const baseMaterial = suma(v?.materiales, r => n(r.cantidad) * n(r.precioUnitario));
  const baseSoportes = suma(v?.soportes, r => n(r.cantidad) * n(r.precioUnitario));

  const subtotal = redondear(baseServicio + baseMaterial + baseSoportes);
  const iva = redondear(redondear(baseServicio * n(v?.ivaServicio)) + redondear(baseMaterial * n(v?.ivaMaterial)));
  const total = redondear(subtotal + iva);

  const anticipo = Math.max(n(v?.anticipo), 0);
  const saldo = redondear(Math.max(total - anticipo, 0));

  return { subtotal, iva, total, anticipo, saldo };
}

// ==========================================
// VALIDADORES
// ==========================================

/** Fila de servicio: si hay montos debe haber tamaño, y si hay tamaño debe haber monto. */
function validarFilaServicio(g: AbstractControl): ValidationErrors | null {
  const v = g.value ?? {};
  const monto = n(v.muroFirme) + n(v.plafonFalso) + n(v.techo) + n(v.desmontaje);
  const err: ValidationErrors = {};
  if (monto > 0 && !v.tamanoPantallas) err['tamanoPantallas'] = true;
  if (v.tamanoPantallas && monto <= 0) err['monto'] = true;
  return Object.keys(err).length ? err : null;
}

/** Fila de material/soporte: una fila vacía es válida; una a medias no. Precio 0 se permite, como en la API. */
function validarFilaLinea(g: AbstractControl): ValidationErrors | null {
  const v = g.value ?? {};
  const cant = n(v.cantidad);
  const desc = String(v.descripcion ?? '').trim();
  if (!cant && vacio(v.precioUnitario) && !desc) return null;

  const err: ValidationErrors = {};
  if (!desc) err['descripcion'] = true;
  if (cant <= 0) err['cantidad'] = true;
  if (vacio(v.precioUnitario) || n(v.precioUnitario) < 0) err['precioUnitario'] = true;
  return Object.keys(err).length ? err : null;
}

/** El registro debe tener al menos un concepto con importe. */
function validarConceptos(f: AbstractControl): ValidationErrors | null {
  const v = f.value ?? {};
  const servicios = (v.datosServicio ?? []).some((r: any) =>
    n(r.muroFirme) + n(r.plafonFalso) + n(r.techo) + n(r.desmontaje) > 0);
  const materiales = (v.materiales ?? []).some((r: any) => n(r.cantidad) * n(r.precioUnitario) > 0);
  const soportes = (v.soportes ?? []).some((r: any) => n(r.cantidad) * n(r.precioUnitario) > 0);
  return servicios || materiales || soportes ? null : { sinConceptos: true };
}

/** El anticipo no puede ser mayor al total. */
function validarAnticipo(f: AbstractControl): ValidationErrors | null {
  const t = calcularTotales(f.value);
  return t.anticipo > t.total ? { anticipoMayor: true } : null;
}

/** El estatus de pago debe coincidir con el anticipo. Recibe cómo traducir el id del estatus a su nombre. */
function validarEstatus(nombreDe: (id: unknown) => string): ValidatorFn {
  return (f: AbstractControl): ValidationErrors | null => {
    const t = calcularTotales(f.value);
    if (t.total <= 0) return null;
    const est = nombreDe(f.value?.estatus);
    const mal =
      (est === 'Pagado' && t.anticipo < t.total) ||
      (est === 'Anticipo' && !(t.anticipo > 0 && t.anticipo < t.total)) ||
      (est === 'Sin pagar' && t.anticipo > 0);
    return mal ? { estatusAnticipo: true } : null;
  };
}

@Component({
  selector: 'app-formsaller',
  standalone: true,
  imports: [CommonModule, Navbar, Footer, ReactiveFormsModule, FormSellerPdf],
  styleUrl: './formsaller.css',
  templateUrl: './formsaller.html',
})
export class Formsaller implements OnInit {
  registroForm!: FormGroup;

  intentoEnvio = false;
  guardadoOk = false;
  /** true mientras se guarda: el botón muestra "Guardando…" y no admite doble clic. */
  readonly guardando = signal(false);
  private readonly toast = inject(ToastService);
  faltantes: Pendiente[] = [];
  progreso = 0;
  totales: Totales = calcularTotales({});

  readonly hoy = this.fechaISO();
  datosPdf: any = null;
  /** La orden que confirmó el servidor; con ella el formulario queda de solo lectura. */
  ordenGuardada: OrdenServicio | null = null;
  /** Cliente y dirección con que se guardó, para la hoja (la orden solo trae el nombre). */
  private clientePdf: Cliente | null = null;
  private direccionPdf: Direccion | null = null;

  // Catálogos de la API
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  /** Todos los empleados activos: cualquiera puede ser técnico (S2 de la spec 08 del backend). */
  readonly empleados = signal<Empleado[]>([]);
  readonly mediosContacto = signal<MedioContacto[]>([]);
  readonly estatusPago = signal<EstatusPago[]>([]);
  readonly formasPago = signal<MetodoPago[]>([]);
  readonly disponibilidades = signal<Disponibilidad[]>([]);
  readonly catalogoProductos = signal<Producto[]>([]);

  /** Cliente por teléfono y dirección (siempre se pide), compartido con el formato de entrega. */
  cd!: ClienteDireccion;

  readonly horas = this.generarHoras(9 * 60 + 30, 18 * 60, 30);

  // Edición (/seller/form/:id): se carga la orden guardada y al guardar se envía PUT
  private readonly ruta = inject(ActivatedRoute);
  readonly idEdicion = Number(this.ruta.snapshot.paramMap.get('id')) || null;
  /** La orden tal como estaba al abrirla: su fecha, folio, responsable y técnicos. */
  ordenOriginal: OrdenServicio | null = null;
  readonly noEncontrada = signal(false);
  private readonly sucursales = signal<Sucursal[]>([]);

  get esEdicion(): boolean { return this.idEdicion != null; }
  /** min del input: hoy, o la fecha guardada si ya pasó (se puede conservar). */
  get minFecha(): string {
    const f = this.ordenOriginal?.fechaInstalacion;
    return f && f < this.hoy ? f : this.hoy;
  }
  readonly ivaOpc = [{ v: TASA_IVA, t: '16%' }, { v: 0, t: 'Sin IVA' }];

  // Campos obligatorios (para el resumen de pendientes y el progreso)
  // La fecha de creación no va aquí: se asigna sola y está bloqueada.
  private readonly requeridos: { key: string; label: string; seccion: Seccion }[] = [
    { key: 'medioContacto', label: 'Medio de contacto', seccion: 'orden' },
    { key: 'empleadoResponsable', label: 'Empleado responsable', seccion: 'orden' },
    { key: 'fechaInstalacion', label: 'Fecha de instalación', seccion: 'orden' },
    { key: 'horaInstalacion', label: 'Hora de instalación', seccion: 'orden' },
    { key: 'estatus', label: 'Estatus', seccion: 'orden' },
    { key: 'telefono', label: 'Teléfono', seccion: 'cliente' },
    { key: 'idCliente', label: 'Elegir o capturar el cliente', seccion: 'cliente' },
    { key: 'nombre', label: 'Nombre del cliente', seccion: 'cliente' },
    { key: 'correo', label: 'Correo del cliente', seccion: 'cliente' },
    { key: 'idDireccion', label: 'Dirección de instalación', seccion: 'cliente' },
    { key: 'direccion', label: 'Calle y número', seccion: 'cliente' },
    { key: 'colonia', label: 'Colonia', seccion: 'cliente' },
    { key: 'ciudad', label: 'Ciudad o alcaldía', seccion: 'cliente' },
    { key: 'cp', label: 'Código postal', seccion: 'cliente' },
    { key: 'formaPago', label: 'Forma de pago', seccion: 'cierre' }
  ];

  constructor(private fb: FormBuilder, private router: Router) {}

  ngOnInit(): void {
    this.registroForm = this.fb.group({
      // Orden de servicio
      folio: [{ value: '(Nuevo)', disabled: true }],
      fecha: [{ value: this.hoy, disabled: true }],
      medioContacto: ['' as number | '', Validators.required],
      empleadoResponsable: ['' as number | '', Validators.required],
      fechaInstalacion: ['', [Validators.required, fechaDesdeHoy(() => this.ordenOriginal?.fechaInstalacion ?? null)]],
      horaInstalacion: ['', Validators.required],
      estatus: ['' as number | '', Validators.required],

      // Cliente (por teléfono) y dirección de la instalación
      ...controlesClienteDireccion(),

      // Tablas dinámicas
      datosServicio: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaServicio())),
      materiales: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaMaterial())),
      soportes: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaSoporte())),
      disponibilidad: ['' as number | ''],

      // IVA como tasa (servicio y material; los soportes van sin IVA)
      ivaServicio: [0],
      ivaMaterial: [0],

      // Cierre
      observaciones: ['', Validators.maxLength(500)],
      formaPago: ['' as number | '', Validators.required],
      anticipo: [null as number | null, Validators.min(0)],
      // Técnicos (opcional): ids de empleado; se asignan después de crear la orden
      tecnicos: [[] as number[]]
    }, { validators: [validarConceptos, validarAnticipo, validarEstatus(id => this.nombreEstatus(id))] });

    this.cd = new ClienteDireccion(this.registroForm, this.http, () => true, () => this.recalcular());
    this.cd.actualizarValidadores();

    // Estatus y anticipo van ligados en los dos sentidos
    this.registroForm.get('estatus')!.valueChanges.subscribe(v => this.anticipoDesdeEstatus(v));
    this.registroForm.get('anticipo')!.valueChanges.subscribe(v => this.estatusDesdeAnticipo(n(v)));

    this.registroForm.valueChanges.subscribe(() => this.recalcular());
    this.recalcular();
    this.cargar();
  }

  /** Carga los catálogos y propone responsable y estatus. */
  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    this.noEncontrada.set(false);
    try {
      const get = <T>(ruta: string) => firstValueFrom(this.http.get<T[]>(`${API}/${ruta}`));
      const [empleados, medios, estatus, metodos, disponibilidades, productos, sucursales, orden] = await Promise.all([
        get<Empleado>('empleados'),
        get<MedioContacto>('medios-contacto'),
        get<EstatusPago>('estatus-pago'),
        get<MetodoPago>('metodos-pago'),
        get<Disponibilidad>('disponibilidades'),
        get<Producto>('productos'),
        this.esEdicion ? get<Sucursal>('sucursales') : Promise.resolve([]),
        this.esEdicion ? firstValueFrom(this.http.get<OrdenServicio>(`${API}/ordenes-servicio/${this.idEdicion}`)) : Promise.resolve(null),
      ]);
      this.empleados.set(empleados);
      this.mediosContacto.set(medios);
      this.estatusPago.set(estatus);
      this.formasPago.set(metodos);
      this.disponibilidades.set(disponibilidades);
      this.catalogoProductos.set(productos);
      this.sucursales.set(sucursales);
      if (orden) await this.llenarConOrden(orden);
      else this.proponer();
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) this.noEncontrada.set(true);
      else this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Llena el formulario con la orden guardada sin disparar los enlaces estatus ↔ anticipo. */
  private async llenarConOrden(o: OrdenServicio): Promise<void> {
    const cliente = await firstValueFrom(this.http.get<Cliente>(`${API}/clientes/${o.idCliente}`));
    this.ordenOriginal = o;
    await this.cd.precargar(cliente.telefono, cliente, o.idDireccion);

    const llenar = (arr: FormArray, crear: () => FormGroup, filas: object[]) => {
      arr.clear({ emitEvent: false });
      for (const f of filas.length ? filas : [{}]) {
        const g = crear();
        g.patchValue(f);
        arr.push(g, { emitEvent: false });
      }
    };
    llenar(this.datosServicio, () => this.crearFilaServicio(), o.pantallas.map(p => ({
      tamanoPantallas: p.tamanoPantallas, muroFirme: n(p.muroFirme) || null, plafonFalso: n(p.plafonFalso) || null,
      techo: n(p.techo) || null, desmontaje: n(p.desmontaje) || null,
    })));
    llenar(this.materiales, () => this.crearFilaMaterial(), o.materiales.map(m => ({
      idProducto: m.idProducto, descripcion: m.descripcion, cantidad: m.cantidad, precioUnitario: n(m.precioUnitario),
    })));
    llenar(this.soportes, () => this.crearFilaSoporte(), o.soportes.map(x => ({
      descripcion: x.descripcion, cantidad: x.cantidad, precioUnitario: n(x.precioUnitario),
    })));

    this.registroForm.patchValue({
      folio: o.folio, fecha: o.fechaCreacion, medioContacto: o.idMedioContacto, empleadoResponsable: o.idEmpleado,
      fechaInstalacion: o.fechaInstalacion, horaInstalacion: String(o.horaInstalacion).slice(0, 5),
      estatus: o.idEstatusPago, disponibilidad: o.idDisponibilidad ?? '', ivaServicio: n(o.ivaServicioTasa),
      ivaMaterial: n(o.ivaMaterialTasa), observaciones: o.observaciones ?? '', formaPago: o.idMetodo,
      anticipo: n(o.anticipo) || null, tecnicos: o.tecnicos.map(t => t.idEmpleado),
    }, { emitEvent: false });
    this.registroForm.updateValueAndValidity({ emitEvent: false });
    this.totales = calcularTotales(this.registroForm.value);
    this.recalcular();
  }

  /** Responsable: el empleado del usuario en sesión. Estatus: «Sin pagar», como antes. */
  private proponer(): void {
    const f = this.registroForm;
    if (vacio(f.get('empleadoResponsable')!.value)) {
      const idUsuario = this.sesion.usuario()?.idUsuario;
      const propio = this.responsables.find(e => idUsuario != null && e.idUsuario === idUsuario);
      if (propio) f.get('empleadoResponsable')!.setValue(propio.idEmpleado);
    }
    if (vacio(f.get('estatus')!.value)) f.get('estatus')!.setValue(this.idEstatus('Sin pagar'), { emitEvent: false });
    this.recalcular();
  }

  /** El responsable genera el folio: sin sucursal la BD no puede asignarlo. */
  get responsables(): Empleado[] {
    const conSucursal = this.empleados().filter(e => e.idSucursal != null);
    const o = this.ordenOriginal;
    if (!o) return conSucursal;
    // RN-06-03: al editar, el guardado o uno de la sucursal del folio (su prefijo)
    const sucursal = this.sucursales().find(s => o.folio.startsWith(s.prefijoFolio + '-'))?.idSucursal;
    return conSucursal.filter(e => e.idEmpleado === o.idEmpleado || e.idSucursal === sucursal);
  }

  nombreEstatus(id: unknown): string {
    return this.estatusPago().find(e => e.idEstatusPago === id)?.nombre ?? '';
  }

  private idEstatus(nombre: string): number | '' {
    return this.estatusPago().find(e => e.nombre === nombre)?.idEstatusPago ?? '';
  }

  // Cliente y dirección (la plantilla usa estos nombres)
  get clienteNuevo() { return this.cd.clienteNuevo; }
  get direccionNueva() { return this.cd.direccionNueva; }
  get clienteElegido() { return this.cd.clienteElegido; }
  get coincidencias() { return this.cd.coincidencias; }
  get buscandoCliente() { return this.cd.buscando; }
  get direcciones() { return this.cd.direcciones; }
  otroCliente(): void { this.cd.otroCliente(); }
  textoDireccion(d: Direccion): string { return this.cd.textoDireccion(d); }

  // Técnicos
  tecnicoElegido(id: number): boolean { return (this.registroForm.get('tecnicos')!.value as number[]).includes(id); }
  alternarTecnico(id: number): void {
    const c = this.registroForm.get('tecnicos')!;
    const actual: number[] = c.value;
    c.setValue(actual.includes(id) ? actual.filter(x => x !== id) : [...actual, id]);
  }

  // ==========================================
  // GETTERS
  // ==========================================
  get datosServicio(): FormArray { return this.registroForm.get('datosServicio') as FormArray; }
  get materiales(): FormArray { return this.registroForm.get('materiales') as FormArray; }
  get soportes(): FormArray { return this.registroForm.get('soportes') as FormArray; }

  private sumaTotales(arr: FormArray): number {
    return arr.controls.reduce((acc, c) => acc + n(c.get('total')?.value), 0);
  }

  private totalesSeccion(arr: FormArray, ivaKey: string) {
    const base = this.sumaTotales(arr);
    const iva = redondear(base * n(this.registroForm.get(ivaKey)?.value));
    return { base, iva, total: base + iva };
  }

  get totServicio() { return this.totalesSeccion(this.datosServicio, 'ivaServicio'); }
  get totMaterial() { return this.totalesSeccion(this.materiales, 'ivaMaterial'); }
  get totSoportes() {
    const base = this.sumaTotales(this.soportes);
    return { base, iva: 0, total: base };
  }

  /** Suma de importes sin IVA de las tres tablas. */
  get subtotal(): number { return this.totales.subtotal; }
  get ivaTotal(): number { return this.totales.iva; }
  get totalPagar(): number { return this.totales.total; }
  get saldo(): number { return this.totales.saldo; }

  // ==========================================
  // FILAS DINÁMICAS
  // ==========================================
  crearFilaServicio(): FormGroup {
    const fila = this.fb.group({
      tamanoPantallas: [''],
      muroFirme: [null as number | null],
      plafonFalso: [null as number | null],
      techo: [null as number | null],
      desmontaje: [null as number | null],
      total: [{ value: 0, disabled: true }]
    }, { validators: validarFilaServicio });

    fila.valueChanges.subscribe(v => {
      const suma = n(v.muroFirme) + n(v.plafonFalso) + n(v.techo) + n(v.desmontaje);
      fila.get('total')?.setValue(suma, { emitEvent: false });
    });
    return fila;
  }

  private crearFilaLinea(conProducto = false): FormGroup {
    const fila = this.fb.group({
      ...(conProducto ? { idProducto: [null as number | null] } : {}),
      cantidad: [null as number | null],
      descripcion: [''],
      precioUnitario: [null as number | null],
      total: [{ value: 0, disabled: true }]
    }, { validators: validarFilaLinea });

    fila.valueChanges.subscribe((v: any) => {
      fila.get('total')?.setValue(n(v.cantidad) * n(v.precioUnitario), { emitEvent: false });
    });
    return fila;
  }

  crearFilaMaterial(): FormGroup { return this.crearFilaLinea(true); }
  crearFilaSoporte(): FormGroup { return this.crearFilaLinea(); }

  addFilaServicio(): void { this.datosServicio.push(this.crearFilaServicio()); }
  addFilaMaterial(): void { this.materiales.push(this.crearFilaMaterial()); }
  addFilaSoporte(): void { this.soportes.push(this.crearFilaSoporte()); }

  removeFilaServicio(i: number): void { if (this.datosServicio.length > 1) this.datosServicio.removeAt(i); }
  removeFilaMaterial(i: number): void { if (this.materiales.length > 1) this.materiales.removeAt(i); }
  removeFilaSoporte(i: number): void { if (this.soportes.length > 1) this.soportes.removeAt(i); }

  /** Al escribir un material: lo liga al producto si coincide exacto, pone cantidad 1 y el precio de lista si está vacío. */
  alEscribirMaterial(ev: Event, i: number): void {
    const fila = this.materiales.at(i);
    const desc = ((ev.target as HTMLInputElement).value ?? '').trim();
    const prod = this.catalogoProductos().find(p => p.nombre.toLowerCase() === desc.toLowerCase());
    const cambios: { idProducto: number | null; cantidad?: number; precioUnitario?: number } = { idProducto: prod?.idProducto ?? null };
    if (desc && !n(fila.get('cantidad')?.value)) cambios.cantidad = 1;
    if (prod && vacio(fila.get('precioUnitario')?.value)) cambios.precioUnitario = prod.precio;
    fila.patchValue(cambios);
  }

  // ==========================================
  // PAGO: ESTATUS LIGADO AL ANTICIPO
  // ==========================================
  /** Marca el total como pagado. */
  cobrarTodo(): void {
    const c = this.registroForm.get('anticipo')!;
    c.setValue(this.totales.total || null);
    c.markAsTouched();
  }

  /** Al cambiar el anticipo se actualiza el estatus. */
  private estatusDesdeAnticipo(anticipo: number): void {
    const total = this.totales.total;
    if (total <= 0) return;
    const estatus = this.idEstatus(anticipo >= total ? 'Pagado' : anticipo > 0 ? 'Anticipo' : 'Sin pagar');
    if (estatus !== '') this.registroForm.get('estatus')!.setValue(estatus, { emitEvent: false });
  }

  /** Al elegir el estatus se ajusta el anticipo. */
  private anticipoDesdeEstatus(id: unknown): void {
    const estatus = this.nombreEstatus(id);
    const anticipo = this.registroForm.get('anticipo')!;
    const total = this.totales.total;

    if (estatus === 'Pagado') {
      anticipo.setValue(total > 0 ? total : null, { emitEvent: false });
    } else if (estatus === 'Sin pagar') {
      anticipo.setValue(null, { emitEvent: false });
    } else if (estatus === 'Anticipo') {
      const a = n(anticipo.value);
      if (a <= 0 || (total > 0 && a >= total)) {
        anticipo.setValue(null, { emitEvent: false });
        this.irA('f-anticipo'); // para que capture cuánto pagó
      }
    }
  }

  /** Texto de ayuda cuando el anticipo no cuadra con el estatus. */
  get mensajeEstatus(): string {
    const est = this.nombreEstatus(this.registroForm.get('estatus')?.value);
    if (est === 'Anticipo') return 'Captura cuánto pagó el cliente (menos que el total).';
    if (est === 'Sin pagar') return 'Sin pagar no lleva anticipo.';
    return 'Pagado requiere que el anticipo sea igual al total.';
  }

  // ==========================================
  // VALIDACIÓN VISUAL
  // ==========================================
  invalido(key: string): boolean {
    const c = this.registroForm.get(key);
    return !!c && c.invalid && (c.touched || this.intentoEnvio);
  }

  valido(key: string): boolean {
    const c = this.registroForm.get(key);
    return !!c && c.valid && c.touched && !!c.value;
  }

  celdaInvalida(fila: AbstractControl, campo: string): boolean {
    return !!fila.errors?.[campo] && (this.intentoEnvio || fila.touched);
  }

  mensaje(key: string): string {
    return mensajeAmable(key, this.registroForm.get(key));
  }

  private recalcular(): void {
    const f = this.registroForm;
    const totalPrevio = this.totales.total;
    this.totales = calcularTotales(f.value);

    // Si está marcado como Pagado y el total cambia, el anticipo sigue al total
    if (this.nombreEstatus(f.get('estatus')!.value) === 'Pagado' && this.totales.total > 0 && this.totales.total !== totalPrevio) {
      f.get('anticipo')!.setValue(this.totales.total, { emitEvent: false });
      this.totales = calcularTotales(f.value);
    }

    const out: Pendiente[] = [];
    const aplicables = this.requeridos.filter(r => this.cd?.aplica(r.key) ?? true);
    for (const r of aplicables) {
      if (f.get(r.key)?.invalid) out.push({ label: r.label, seccion: r.seccion, id: 'f-' + r.key });
    }

    this.datosServicio.controls.forEach((c, i) => {
      if (c.errors?.['tamanoPantallas'])
        out.push({ label: `Servicio, fila ${i + 1}: elige el tamaño`, seccion: 'conceptos', id: `svc-${i}-tamanoPantallas` });
      if (c.errors?.['monto'])
        out.push({ label: `Servicio, fila ${i + 1}: captura un monto`, seccion: 'conceptos', id: `svc-${i}-muroFirme` });
    });

    const lineas: [FormArray, string, string][] = [
      [this.materiales, 'mat', 'Material'],
      [this.soportes, 'sop', 'Soporte']
    ];
    for (const [arr, pref, nombre] of lineas) {
      arr.controls.forEach((c, i) => {
        const e = c.errors;
        if (!e) return;
        if (e['cantidad']) out.push({ label: `${nombre}, fila ${i + 1}: cantidad`, seccion: 'conceptos', id: `${pref}-${i}-cantidad` });
        if (e['descripcion']) out.push({ label: `${nombre}, fila ${i + 1}: descripción`, seccion: 'conceptos', id: `${pref}-${i}-descripcion` });
        if (e['precioUnitario']) out.push({ label: `${nombre}, fila ${i + 1}: precio unitario`, seccion: 'conceptos', id: `${pref}-${i}-precioUnitario` });
      });
    }

    if (f.hasError('sinConceptos')) {
      out.push({ label: 'Agrega al menos un servicio, material o soporte', seccion: 'conceptos', id: 'svc-0-tamanoPantallas' });
    }
    if (f.hasError('anticipoMayor')) {
      out.push({ label: 'El anticipo es mayor al total', seccion: 'cierre', id: 'f-anticipo' });
    }
    if (f.hasError('estatusAnticipo')) {
      out.push({ label: 'El anticipo no coincide con el estatus', seccion: 'cierre', id: 'f-anticipo' });
    }
    if (f.get('anticipo')?.invalid) {
      out.push({ label: 'Anticipo', seccion: 'cierre', id: 'f-anticipo' });
    }

    this.faltantes = out;
    const total = aplicables.length + 1; // + conceptos
    this.progreso = Math.max(0, Math.round(((total - out.length) / total) * 100));
  }

  pendientes(s: Seccion): number {
    return this.faltantes.filter(p => p.seccion === s).length;
  }

  estadoSeccion(s: Seccion): 'ok' | 'error' | 'pendiente' {
    if (this.pendientes(s) === 0) return 'ok';
    return this.intentoEnvio ? 'error' : 'pendiente';
  }

  textoSeccion(s: Seccion): string {
    const p = this.pendientes(s);
    return p === 0 ? 'Completo' : p === 1 ? '1 pendiente' : `${p} pendientes`;
  }

  // ==========================================
  // CAPTURA RÁPIDA
  // ==========================================
  /** Enter avanza al siguiente campo (en lugar de enviar el formulario). */
  onEnter(ev: Event): void {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement)) return;
    ev.preventDefault();

    const form = ev.currentTarget as HTMLElement;
    const campos = Array.from(form.querySelectorAll<HTMLElement>(
      'input:not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])'
    ));
    let i = campos.indexOf(t) + 1;
    while (t.type === 'radio' && campos[i] instanceof HTMLInputElement
           && (campos[i] as HTMLInputElement).name === t.name) i++;
    campos[i]?.focus();
  }

  seleccionarTodo(ev: Event): void {
    const t = ev.target;
    if (t instanceof HTMLInputElement && ['text', 'number', 'tel'].includes(t.type)) t.select();
  }

  soloDigitos(ev: Event, key: string): void {
    const el = ev.target as HTMLInputElement;
    const limpio = el.value.replace(/\D/g, '');
    if (limpio !== el.value) {
      el.value = limpio;
      this.registroForm.get(key)?.setValue(limpio);
    }
  }

  irA(id: string | undefined): void {
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => el.focus({ preventScroll: true }), 250);
  }

  irAlSiguiente(): void {
    this.irA(this.faltantes[0]?.id);
  }

  // ==========================================
  // GUARDAR
  // ==========================================
  async guardar(): Promise<void> {
    if (this.guardando() || this.ordenGuardada) return;
    this.intentoEnvio = true;
    this.guardadoOk = false;
    this.recalcular();

    if (this.registroForm.invalid) {
      this.registroForm.markAllAsTouched();
      this.avisarFaltantes();
      this.irAlSiguiente();
      return;
    }

    this.guardando.set(true);
    let orden: OrdenServicio;
    try {
      // asegurar() recuerda lo ya creado: reintentar no duplica cliente ni dirección
      const { idCliente, idDireccion } = await this.cd.asegurar();
      const cuerpo = this.armarOrden(idCliente, idDireccion!);
      const res = await firstValueFrom(this.esEdicion
        ? this.http.put<Respuesta<OrdenServicio>>(`${API}/ordenes-servicio/${this.idEdicion}`, cuerpo)
        : this.http.post<Respuesta<OrdenServicio>>(`${API}/ordenes-servicio`, cuerpo));
      orden = res.datos;
    } catch {
      // El interceptor ya avisó; el formulario queda como estaba para corregir y reintentar
      this.guardando.set(false);
      return;
    }

    // La orden ya existe: si fallan los técnicos no se vuelve a crear, se asignan desde el panel
    const tecnicos: number[] = this.registroForm.get('tecnicos')!.value;
    let sinTecnicos = false;
    if (this.tecnicosPorEnviar(tecnicos)) {
      try {
        const res = await firstValueFrom(this.http.put<Respuesta<OrdenServicio>>(
          `${API}/ordenes-servicio/${orden.idOrden}/tecnicos`, { idEmpleados: tecnicos }));
        orden = res.datos;
      } catch {
        sinTecnicos = true;
      }
    }
    this.guardando.set(false);
    this.mostrarGuardada(orden, sinTecnicos);
  }

  /** Alta: si se eligió alguno. Edición: solo si la lista cambió (PUT /tecnicos avisa por correo). */
  private tecnicosPorEnviar(tecnicos: number[]): boolean {
    const antes = this.ordenOriginal?.tecnicos.map(t => t.idEmpleado);
    if (!antes) return tecnicos.length > 0;
    return antes.length !== tecnicos.length || tecnicos.some(id => !antes.includes(id));
  }

  /** Cuerpo de POST /ordenes-servicio: sin folio, fecha ni totales (los pone la BD). Las filas vacías no se envían. */
  armarOrden(idCliente: number, idDireccion: number) {
    const v = this.registroForm.getRawValue();
    const dec = (x: unknown) => (vacio(x) ? 0 : Number(x));
    return {
      fechaInstalacion: v.fechaInstalacion,
      horaInstalacion: v.horaInstalacion,
      observaciones: String(v.observaciones ?? '').trim() || null,
      ivaServicioTasa: n(v.ivaServicio),
      ivaMaterialTasa: n(v.ivaMaterial),
      anticipo: n(v.anticipo),
      idCliente,
      idDireccion,
      idMedioContacto: v.medioContacto,
      idEmpleado: v.empleadoResponsable,
      idEstatusPago: v.estatus,
      idMetodo: v.formaPago,
      idDisponibilidad: vacio(v.disponibilidad) ? null : v.disponibilidad,
      pantallas: (v.datosServicio as any[]).filter(r => r.tamanoPantallas).map(r => ({
        tamanoPantallas: r.tamanoPantallas,
        muroFirme: dec(r.muroFirme), plafonFalso: dec(r.plafonFalso), techo: dec(r.techo), desmontaje: dec(r.desmontaje),
      })),
      materiales: (v.materiales as any[]).filter(r => String(r.descripcion ?? '').trim()).map(r => ({
        idProducto: r.idProducto ?? null,
        descripcion: String(r.descripcion).trim(),
        cantidad: n(r.cantidad),
        precioUnitario: n(r.precioUnitario),
      })),
      soportes: (v.soportes as any[]).filter(r => r.descripcion).map(r => ({
        descripcion: r.descripcion, cantidad: n(r.cantidad), precioUnitario: n(r.precioUnitario),
      })),
    };
  }

  /** Folio, fecha e importes oficiales; el formulario queda de solo lectura. */
  private mostrarGuardada(o: OrdenServicio, sinTecnicos: boolean): void {
    const v = this.registroForm.getRawValue();
    this.clientePdf = { idCliente: o.idCliente, nombre: o.nombreCliente, empresa: v.empresa || null, telefono: v.telefono, correo: v.correo || null };
    this.direccionPdf = {
      idDireccion: o.idDireccion, idCliente: o.idCliente, direccion: v.direccion, colonia: v.colonia,
      ciudad: v.ciudad, cp: v.cp, referencias: v.referencias || null,
    };
    this.ordenGuardada = o;
    this.registroForm.patchValue({ folio: o.folio, fecha: o.fechaCreacion }, { emitEvent: false });
    this.registroForm.disable({ emitEvent: false });
    this.totales = {
      subtotal: n(o.subtotal), iva: n(o.iva), total: n(o.total), anticipo: n(o.anticipo), saldo: n(o.saldo),
    };
    this.faltantes = [];
    this.progreso = 100;
    this.guardadoOk = true;
    if (sinTecnicos) {
      this.toast.error(`Orden ${o.folio} ${this.esEdicion ? "actualizada sin cambiar los técnicos" : "guardada sin técnicos"}`,
        'No se pudieron asignar los técnicos. Asígnalos desde el panel del vendedor.');
    } else {
      this.toast.exito(`¡Listo! Orden ${o.folio} ${this.esEdicion ? 'actualizada' : 'guardada'}`, 'El servidor confirmó los importes.');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Limpia el formulario para capturar otra orden, conservando al responsable. */
  nuevo(): void {
    const responsable = this.registroForm.get('empleadoResponsable')!.value;
    this.ordenGuardada = null;
    this.clientePdf = this.direccionPdf = null;
    this.cd.reiniciar();
    this.registroForm.enable({ emitEvent: false });
    for (const [arr, crear] of [
      [this.datosServicio, () => this.crearFilaServicio()],
      [this.materiales, () => this.crearFilaMaterial()],
      [this.soportes, () => this.crearFilaSoporte()],
    ] as [FormArray, () => FormGroup][]) {
      arr.clear({ emitEvent: false });
      for (let i = 0; i < FILAS_INICIALES; i++) arr.push(crear(), { emitEvent: false });
    }
    this.totales = calcularTotales({});
    this.registroForm.reset({
      folio: '(Nuevo)', fecha: this.hoy, medioContacto: '', empleadoResponsable: responsable,
      fechaInstalacion: '', horaInstalacion: '', estatus: this.idEstatus('Sin pagar'),
      telefono: '', idCliente: '', idDireccion: '', disponibilidad: '',
      ivaServicio: 0, ivaMaterial: 0, observaciones: '', formaPago: '', anticipo: null, tecnicos: [],
    }, { emitEvent: false });
    ['folio', 'fecha'].forEach(k => this.registroForm.get(k)!.disable({ emitEvent: false }));
    this.cd.bloquearDatosCliente();
    this.cd.actualizarValidadores();

    this.datosPdf = null;
    this.intentoEnvio = false;
    this.guardadoOk = false;
    this.recalcular();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Aviso amable cuando faltan datos: dice cuántos y que se marcaron en rojo. */
  private avisarFaltantes(): void {
    const n = this.faltantes.length;
    this.toast.error(
      n === 1 ? 'Falta 1 dato para continuar' : `Faltan ${n} datos para continuar`,
      'Te llevamos al primero. Los que faltan están marcados en rojo.'
    );
  }

  /** La hoja se arma con lo que guardó el servidor; antes de guardar no hay folio. */
  abrirPdf(): void {
    if (this.ordenGuardada) this.datosPdf = ordenAPdf(this.ordenGuardada, this.clientePdf, this.direccionPdf);
  }

  goToMain(): void {
    this.router.navigate(['/seller/main']);
  }

  /** Genera horarios entre dos horas (en minutos desde medianoche) con el intervalo indicado. */
  private generarHoras(inicio: number, fin: number, paso: number): { v: string; t: string }[] {
    const p = (x: number) => String(x).padStart(2, '0');
    const out: { v: string; t: string }[] = [];
    for (let m = inicio; m <= fin; m += paso) {
      const h = Math.floor(m / 60), min = m % 60;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      out.push({ v: `${p(h)}:${p(min)}`, t: `${p(h12)}:${p(min)} ${h < 12 ? 'AM' : 'PM'}` });
    }
    return out;
  }

  private fechaISO(): string {
    const d = new Date();
    const p = (x: number) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
}
