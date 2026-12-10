import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators,
  AbstractControl, ValidationErrors, ValidatorFn
} from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Sesion } from '../../auth/sesion';
import { DeliveryPdf } from '../../shared/pdf-templates/delivery-pdf/delivery-pdf'; // ajusta la ruta a donde quedó tu componente
import { ToastService } from '../../shared/ui/toast/toast.service';
import { mensajeAmable } from '../../shared/ui/mensajes';

type Seccion = 'venta' | 'cliente' | 'entrega' | 'productos' | 'pago';

interface Pendiente {
  label: string;
  seccion: Seccion;
  id: string; 
}

export interface Sucursal { idSucursal: number; nombre: string; }
export interface Empleado { idEmpleado: number; nombre: string; idSucursal: number | null; idUsuario: number | null; }
export interface MedioContacto { idMedioContacto: number; nombre: string; }
export interface MetodoPago { idMetodo: number; tipo: string; }
export interface EstatusPago { idEstatusPago: number; nombre: string; }
export interface Producto { idProducto: number; nombre: string; precio: number; }
export interface Cliente { idCliente: number; nombre: string; empresa: string | null; telefono: string; correo: string | null; }
export interface DetalleEntrega {
  idDetalle: number; idProducto: number | null; descripcion: string; cantidad: number; precioUnitario: number; importe: number;
}
/** EntregaDTO de la API (solo los campos que usa esta pantalla). */
export interface Entrega {
  idEntrega: number; folio: string; fecha: string; tipoEntrega: string; fechaEntrega: string;
  subtotal: number; descuento: number; costoEnvio: number; tasaIva: number; iva: number; total: number;
  anticipo: number; saldo: number; detalle: DetalleEntrega[];
}
interface Respuesta<T> { mensaje: string; datos: T; }

export interface Direccion {
  idDireccion: number; direccion: string; colonia: string; ciudad: string; cp: string; referencias: string | null; idCliente: number;
}

const API = '/api/v1/gestik';

interface Totales {
  subtotal: number;
  descuento: number;
  envio: number;
  iva: number;
  total: number;
  anticipo: number;
  saldo: number;
}

const n = (v: unknown): number => Number(v) || 0;
// Half-up a centavos, como la API (EPSILON evita que 1.005 quede en 1.00)
const redondear = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;
const vacio = (v: unknown): boolean => v === null || v === undefined || v === '';

const FILAS_INICIALES = 2;
const CLAVE_RECORDAR = 'delivery.ultimos';
const TASA_IVA = 0.16; // el IVA se suma al precio, como en la API (RN-09-05 del backend)
const ORDEN_SECCIONES: Seccion[] = ['venta', 'cliente', 'entrega', 'productos', 'pago'];

// ==========================================
// CÁLCULO DE TOTALES
// ==========================================

/** Estimado de subtotal, IVA, total y saldo con la fórmula de la API; al guardar mandan los del servidor. */
export function calcularTotales(v: any): Totales {
  const filas: any[] = v?.productos ?? [];
  const subtotal = redondear(filas.reduce((s, r) => s + n(r?.cantidad) * n(r?.precio), 0));

  const descuento = Math.max(n(v?.descuento), 0);
  const conEnvio = v?.tipoEntrega === 'Domicilio' || v?.tipoEntrega === 'Envio';
  const envio = conEnvio ? Math.max(n(v?.envio), 0) : 0;

  const base = subtotal - descuento + envio;
  const iva = redondear(base * TASA_IVA);
  const total = redondear(base + iva);

  const anticipo = Math.max(n(v?.anticipo), 0);
  const saldo = redondear(Math.max(total - anticipo, 0));

  return { subtotal, descuento, envio, iva, total, anticipo, saldo };
}

// ==========================================
// VALIDADORES
// ==========================================

/** Fila de producto: vacía es válida; si captura algo, debe capturar cantidad, descripción y precio. */
function validarFilaProducto(g: AbstractControl): ValidationErrors | null {
  const v = g.value ?? {};
  const cant = n(v.cantidad);
  const desc = String(v.descripcion ?? '').trim();
  const sinPrecio = vacio(v.precio);
  if (!cant && !desc && sinPrecio) return null;

  const err: ValidationErrors = {};
  if (cant <= 0) err['cantidad'] = true;
  if (!desc) err['descripcion'] = true;
  if (sinPrecio || n(v.precio) < 0) err['precio'] = true;
  return Object.keys(err).length ? err : null;
}

/** Debe haber al menos un producto completo. */
function validarProductos(f: AbstractControl): ValidationErrors | null {
  const filas: any[] = f.value?.productos ?? [];
  const hay = filas.some(r => n(r.cantidad) > 0 && String(r.descripcion ?? '').trim() && !vacio(r.precio));
  return hay ? null : { sinProductos: true };
}

/** El anticipo no puede ser mayor al total. */
function validarAnticipo(f: AbstractControl): ValidationErrors | null {
  const t = calcularTotales(f.value);
  return t.anticipo > t.total ? { anticipoMayor: true } : null;
}

/** El descuento no puede superar el subtotal (la API responde 400). */
function validarDescuento(f: AbstractControl): ValidationErrors | null {
  const t = calcularTotales(f.value);
  return t.descuento > t.subtotal ? { descuentoMayor: true } : null;
}

/** El estatus de pago debe coincidir con el anticipo. Recibe cómo traducir el id del estatus a su nombre. */
function validarEstatus(nombreDe: (id: unknown) => string): ValidatorFn {
  return (f: AbstractControl): ValidationErrors | null => {
    const t = calcularTotales(f.value);
    if (t.total <= 0) return null;
    const est = nombreDe(f.value?.disponibilidad);
    const mal =
      (est === 'Pagado' && t.anticipo < t.total) ||
      (est === 'Anticipo' && !(t.anticipo > 0 && t.anticipo < t.total)) ||
      (est === 'Sin pagar' && t.anticipo > 0);
    return mal ? { estatusAnticipo: true } : null;
  };
}

@Component({
  selector: 'app-delivery',
  imports: [CommonModule, Navbar, Footer, ReactiveFormsModule, DeliveryPdf],
  styleUrl: './delivery.css',
  templateUrl: './delivery.html',
})
export class Delivery implements OnInit {
  registroForm!: FormGroup;

  intentoEnvio = false;
  guardadoOk = false;
  /** true mientras se guarda: el botón muestra "Guardando…" y no admite doble clic. */
  readonly guardando = signal(false);
  private readonly toast = inject(ToastService);
  faltantes: Pendiente[] = [];
  progreso = 0;
  totales: Totales = calcularTotales({});

  /** Datos que se le pasan al PDF; null = vista previa cerrada. */
  pdfDatos: any = null;

  readonly hoy = this.fechaISO();

  // Catálogos de la API
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly sucursales = signal<Sucursal[]>([]);
  /** Solo empleados con sucursal: sin ella la BD no puede generar el folio. */
  readonly empleados = signal<Empleado[]>([]);
  readonly mediosVenta = signal<MedioContacto[]>([]);
  readonly formasPago = signal<MetodoPago[]>([]);
  readonly estatusPago = signal<EstatusPago[]>([]);
  readonly catalogoProductos = signal<Producto[]>([]);

  // Cliente y dirección: idCliente vale un id, 'nuevo' o ''; idDireccion un id, 'nueva' o ''
  readonly coincidencias = signal<Cliente[]>([]);
  readonly buscandoCliente = signal(false);
  readonly direcciones = signal<Direccion[]>([]);
  private telefonoBuscado = '';
  /** Lo ya creado en un intento anterior: reintentar no lo duplica (RF-04-07). */
  private clienteCreado: number | null = null;
  private direccionCreada: number | null = null;
  /** Respuesta de POST /entregas; mientras exista, el formulario es de solo lectura. */
  entregaGuardada: Entrega | null = null;

  readonly tiposEntrega = [
    { v: 'Domicilio', t: 'A domicilio' },
    { v: 'Envio', t: 'Envío' },
    { v: 'Sucursal', t: 'En sucursal' }
  ];

  readonly ivaPorcentaje = Math.round(TASA_IVA * 100);

  // Campos obligatorios
  private readonly requeridos: { key: string; label: string; seccion: Seccion }[] = [
    { key: 'fecha', label: 'Fecha del registro', seccion: 'venta' },
    { key: 'sucursalSalida', label: 'Sucursal de salida', seccion: 'venta' },
    { key: 'vendedor', label: 'Quién realizó la venta', seccion: 'venta' },
    { key: 'medioVenta', label: 'Medio de venta', seccion: 'venta' },
    { key: 'telefono', label: 'Teléfono', seccion: 'cliente' },
    { key: 'idCliente', label: 'Elegir o capturar el cliente', seccion: 'cliente' },
    { key: 'nombre', label: 'Nombre del cliente', seccion: 'cliente' },
    { key: 'correo', label: 'Correo del cliente', seccion: 'cliente' },
    { key: 'tipoEntrega', label: 'Tipo de entrega', seccion: 'entrega' },
    { key: 'fechaEntrega', label: 'Fecha de entrega', seccion: 'entrega' },
    { key: 'sucursalEntrega', label: 'Sucursal donde recoge', seccion: 'entrega' },
    { key: 'idDireccion', label: 'Dirección de entrega', seccion: 'entrega' },
    { key: 'direccion', label: 'Calle y número', seccion: 'entrega' },
    { key: 'colonia', label: 'Colonia', seccion: 'entrega' },
    { key: 'ciudad', label: 'Ciudad o alcaldía', seccion: 'entrega' },
    { key: 'cp', label: 'Código postal', seccion: 'entrega' },
    { key: 'formaPago', label: 'Forma de pago', seccion: 'pago' },
    { key: 'disponibilidad', label: 'Estatus de pago', seccion: 'pago' }
  ];

  constructor(private fb: FormBuilder, private router: Router) {}

  ngOnInit(): void {
    const b = this.valoresBase();

    this.registroForm = this.fb.group({
      folio: [{ value: b.folio, disabled: true }],
       fecha: [{ value: this.hoy, disabled: true }],

      // Sucursal y venta (sucursal y vendedor se recuerdan de la última captura)
      sucursalSalida: [b.sucursalSalida, Validators.required],
      vendedor: [b.vendedor, Validators.required],
      medioVenta: [b.medioVenta, Validators.required],

      // Cliente: se busca por teléfono; nombre, empresa y correo solo se capturan si es nuevo
      telefono: [b.telefono, [Validators.required, Validators.pattern(/^\d{10}$/)]],
      idCliente: [b.idCliente as number | 'nuevo' | '', Validators.required],
      nombre: [{ value: b.nombre, disabled: true }, [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
      empresa: [{ value: b.empresa, disabled: true }, Validators.maxLength(100)],
      correo: [{ value: b.correo, disabled: true }, [Validators.email, Validators.maxLength(120)]],

      // Entrega
      tipoEntrega: [b.tipoEntrega, Validators.required],
      fechaEntrega: [b.fechaEntrega, Validators.required],
      sucursalEntrega: [b.sucursalEntrega],   // solo si recoge en sucursal
      idDireccion: [b.idDireccion as number | 'nueva' | ''], // solo si es domicilio o envío
      direccion: [b.direccion],               // solo si la dirección es nueva
      colonia: [b.colonia],
      ciudad: [b.ciudad],
      cp: [b.cp],
      referencias: [b.referencias, Validators.maxLength(250)],

      // Productos
      productos: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaProducto())),

      // Pago
      descuento: [b.descuento, Validators.min(0)],
      envio: [b.envio, Validators.min(0)],
      anticipo: [b.anticipo, Validators.min(0)],
      formaPago: [b.formaPago, Validators.required],
      disponibilidad: [b.disponibilidad, Validators.required],
      observaciones: [b.observaciones]
    }, { validators: [validarProductos, validarDescuento, validarAnticipo, validarEstatus(id => this.nombreEstatus(id))] });

    // Al cambiar el tipo de entrega se piden unos datos u otros
    this.registroForm.get('tipoEntrega')!.valueChanges.subscribe(() => this.actualizarCondicionales());
    this.registroForm.get('telefono')!.valueChanges.subscribe(t => this.buscarCliente(String(t ?? '')));
    this.registroForm.get('idCliente')!.valueChanges.subscribe(id => this.alCambiarCliente(id));
    this.registroForm.get('idDireccion')!.valueChanges.subscribe(id => this.alCambiarDireccion(id));

    // Estatus de pago y anticipo van ligados en los dos sentidos
    this.registroForm.get('disponibilidad')!.valueChanges.subscribe(v => this.anticipoDesdeEstatus(v));
    this.registroForm.get('anticipo')!.valueChanges.subscribe(v => this.estatusDesdeAnticipo(n(v)));
    this.registroForm.valueChanges.subscribe(() => {
      this.asegurarFilaLibre();
      this.recalcular();
    });
    this.recalcular();
    this.cargar();
  }

  /** Carga los catálogos y, ya con ellos, propone vendedor y sucursal de salida. */
  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(false);
    try {
      const get = <T>(ruta: string) => firstValueFrom(this.http.get<T[]>(`${API}/${ruta}`));
      const [sucursales, empleados, medios, metodos, estatus, productos] = await Promise.all([
        get<Sucursal>('sucursales'),
        get<Empleado>('empleados'),
        get<MedioContacto>('medios-contacto'),
        get<MetodoPago>('metodos-pago'),
        get<EstatusPago>('estatus-pago'),
        get<Producto>('productos'),
      ]);
      this.sucursales.set(sucursales);
      this.empleados.set(empleados.filter(e => e.idSucursal != null));
      this.mediosVenta.set(medios);
      this.formasPago.set(metodos);
      this.estatusPago.set(estatus);
      this.catalogoProductos.set(productos);
      this.proponerVenta();
    } catch {
      this.errorCarga.set(true);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Vendedor: el de la sesión o el último recordado. Sucursal de salida: la recordada o la del vendedor. */
  private proponerVenta(): void {
    const f = this.registroForm;
    const r = this.recordado();
    if (vacio(f.get('vendedor')!.value)) {
      const idUsuario = this.sesion.usuario()?.idUsuario;
      const propio = this.empleados().find(e => idUsuario != null && e.idUsuario === idUsuario);
      f.get('vendedor')!.setValue(propio?.idEmpleado ?? r.vendedor);
    }
    if (vacio(f.get('sucursalSalida')!.value)) {
      const vendedor = this.empleados().find(e => e.idEmpleado === f.get('vendedor')!.value);
      f.get('sucursalSalida')!.setValue(r.sucursal ?? vendedor?.idSucursal ?? '');
    }
  }

  nombreSucursal(id: unknown): string {
    return this.sucursales().find(s => s.idSucursal === id)?.nombre ?? '';
  }

  nombreEstatus(id: unknown): string {
    return this.estatusPago().find(e => e.idEstatusPago === id)?.nombre ?? '';
  }

  private idEstatus(nombre: string): number | '' {
    return this.estatusPago().find(e => e.nombre === nombre)?.idEstatusPago ?? '';
  }

  /** Vendedores con la forma que espera el PDF. */
  get empleadosPdf(): { id: number; nombre: string }[] {
    return this.empleados().map(e => ({ id: e.idEmpleado, nombre: e.nombre }));
  }

  /** Valores con los que empieza (y se reinicia) el formulario. */
  private valoresBase() {
    const r = this.recordado();
    return {
      folio: '(Nuevo)',
      fecha: this.fechaISO(),
      sucursalSalida: r.sucursal ?? '',
      vendedor: r.vendedor ?? '',
      medioVenta: '',
      telefono: '',
      idCliente: '' as number | 'nuevo' | '',
      nombre: '',
      empresa: '',
      correo: '',
      tipoEntrega: '',
      fechaEntrega: '',
      sucursalEntrega: '',
      idDireccion: '' as number | 'nueva' | '',
      direccion: '',
      colonia: '',
      ciudad: '',
      cp: '',
      referencias: '',
      descuento: null as number | null,
      envio: null as number | null,
      anticipo: null as number | null,
      formaPago: '',
      disponibilidad: '',
      observaciones: ''
    };
  }

  // ==========================================
  // RECORDAR ÚLTIMA SUCURSAL Y VENDEDOR
  // ==========================================
  /** Últimos ids usados, solo si siguen en los catálogos. */
  private recordado(): { sucursal: number | null; vendedor: number | null } {
    try {
      const r = JSON.parse(localStorage.getItem(CLAVE_RECORDAR) ?? '{}');
      const sucursal = this.sucursales().some(s => s.idSucursal === r.sucursal) ? r.sucursal : null;
      const vendedor = this.empleados().some(e => e.idEmpleado === r.vendedor) ? r.vendedor : null;
      return { sucursal, vendedor };
    } catch {
      return { sucursal: null, vendedor: null };
    }
  }

  private recordar(v: any): void {
    try {
      localStorage.setItem(CLAVE_RECORDAR, JSON.stringify({ sucursal: v.sucursalSalida, vendedor: v.vendedor }));
    } catch { /* sin almacenamiento disponible: no pasa nada */ }
  }

  // ==========================================
  // GETTERS
  // ==========================================
  get productos(): FormArray { return this.registroForm.get('productos') as FormArray; }

  get tipo(): string { return this.registroForm?.get('tipoEntrega')?.value ?? ''; }
  get esSucursal(): boolean { return this.tipo === 'Sucursal'; }
  get requiereDomicilio(): boolean { return this.tipo === 'Domicilio' || this.tipo === 'Envio'; }

  private actualizarCondicionales(): void {
    const req = (key: string, on: boolean, extra: ValidatorFn[] = []) => {
      const c = this.registroForm.get(key)!;
      c.setValidators(on ? [Validators.required, ...extra] : null);
      c.updateValueAndValidity({ emitEvent: false });
    };

    // Si recoge en sucursal, sugiere la misma sucursal de salida
    if (this.esSucursal) {
      const entrega = this.registroForm.get('sucursalEntrega')!;
      const salida = this.registroForm.get('sucursalSalida')!.value;
      if (!entrega.value && salida) entrega.setValue(salida, { emitEvent: false });
    }

    const nueva = this.requiereDomicilio && this.direccionNueva;
    req('sucursalEntrega', this.esSucursal);
    req('idDireccion', this.requiereDomicilio);
    req('direccion', nueva, [Validators.maxLength(150)]);
    req('colonia', nueva, [Validators.maxLength(75)]);
    req('ciudad', nueva, [Validators.maxLength(75)]);
    req('cp', nueva, [Validators.pattern(/^\d{5}$/)]);
  }

  private aplica(key: string): boolean {
    if (key === 'sucursalEntrega') return this.esSucursal;
    if (key === 'idDireccion') return this.requiereDomicilio;
    if (['direccion', 'colonia', 'ciudad', 'cp'].includes(key)) return this.requiereDomicilio && this.direccionNueva;
    if (['nombre', 'correo'].includes(key)) return this.clienteNuevo;
    return true;
  }

  // ==========================================
  // CLIENTE Y DIRECCIÓN
  // ==========================================
  get clienteNuevo(): boolean { return this.registroForm?.get('idCliente')?.value === 'nuevo'; }
  get direccionNueva(): boolean { return this.registroForm?.get('idDireccion')?.value === 'nueva'; }

  /** Cliente elegido de la lista (null si es nuevo o aún no se elige). */
  get clienteElegido(): Cliente | null {
    const id = this.registroForm?.get('idCliente')?.value;
    return this.coincidencias().find(c => c.idCliente === id) ?? null;
  }

  /** Con 10 dígitos busca al cliente; si el teléfono cambia, suelta al cliente elegido. */
  private async buscarCliente(telefono: string): Promise<void> {
    if (telefono === this.telefonoBuscado) return;
    this.telefonoBuscado = telefono;
    this.coincidencias.set([]);
    this.registroForm.get('idCliente')!.setValue('');
    if (!/^\d{10}$/.test(telefono)) return;

    this.buscandoCliente.set(true);
    try {
      const lista = await firstValueFrom(this.http.get<Cliente[]>(`${API}/clientes`, { params: { telefono } }));
      if (telefono !== this.telefonoBuscado) return; // ya escribieron otro
      this.coincidencias.set(lista);
      if (!lista.length) this.registroForm.get('idCliente')!.setValue('nuevo');
    } catch {
      // El aviso lo pone el interceptor; se puede capturar como cliente nuevo
      if (telefono === this.telefonoBuscado) this.registroForm.get('idCliente')!.setValue('nuevo');
    } finally {
      this.buscandoCliente.set(false);
    }
  }

  /** "Es otro cliente": se captura uno nuevo con el mismo teléfono. */
  otroCliente(): void {
    this.registroForm.get('idCliente')!.setValue('nuevo');
  }

  private async alCambiarCliente(id: unknown): Promise<void> {
    const f = this.registroForm;
    this.clienteCreado = null;
    const elegido = this.clienteElegido;
    const datos = ['nombre', 'empresa', 'correo'];
    if (id === 'nuevo') {
      datos.forEach(k => f.get(k)!.enable({ emitEvent: false }));
      f.patchValue({ nombre: '', empresa: '', correo: '' }, { emitEvent: false });
    } else {
      datos.forEach(k => f.get(k)!.disable({ emitEvent: false }));
      f.patchValue({ nombre: elegido?.nombre ?? '', empresa: elegido?.empresa ?? '', correo: elegido?.correo ?? '' }, { emitEvent: false });
    }

    this.direcciones.set([]);
    f.get('idDireccion')!.setValue(id === 'nuevo' ? 'nueva' : '');
    if (!elegido) return;
    try {
      const lista = await firstValueFrom(this.http.get<Direccion[]>(`${API}/clientes/${elegido.idCliente}/direcciones`));
      if (f.get('idCliente')!.value !== elegido.idCliente) return;
      this.direcciones.set(lista);
      if (!lista.length) f.get('idDireccion')!.setValue('nueva');
    } catch {
      if (f.get('idCliente')!.value === elegido.idCliente) f.get('idDireccion')!.setValue('nueva');
    }
  }

  /** Una dirección existente llena los campos (los usa el PDF); una nueva los deja en blanco. */
  private alCambiarDireccion(id: unknown): void {
    this.direccionCreada = null;
    const d = this.direcciones().find(x => x.idDireccion === id);
    this.registroForm.patchValue({
      direccion: d?.direccion ?? '', colonia: d?.colonia ?? '', ciudad: d?.ciudad ?? '',
      cp: d?.cp ?? '', referencias: d?.referencias ?? '',
    }, { emitEvent: false });
    this.actualizarCondicionales();
  }

  /** Texto corto de una dirección para elegirla. */
  textoDireccion(d: Direccion): string {
    return `${d.direccion}, ${d.colonia}, ${d.ciudad}, C.P. ${d.cp}`;
  }

  // ==========================================
  // FECHA DE ENTREGA
  // ==========================================
  /** Atajos "Hoy" y "Mañana". */
  fijarEntrega(dias: number): void {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    const c = this.registroForm.get('fechaEntrega')!;
    c.setValue(this.fechaISO(d));
    c.markAsTouched();
  }

  // ==========================================
  // FILAS DE PRODUCTOS
  // ==========================================
  crearFilaProducto(): FormGroup {
    return this.fb.group({
      idProducto: [null as number | null],
      cantidad: [null as number | null],
      descripcion: [''],
      precio: [null as number | null]
    }, { validators: validarFilaProducto });
  }

  addFilaProducto(): void { this.productos.push(this.crearFilaProducto()); }
  removeFilaProducto(i: number): void { if (this.productos.length > 1) this.productos.removeAt(i); }

  /** Siempre queda una fila libre al final: al empezar a llenar la última, se agrega otra. */
  private asegurarFilaLibre(): void {
    const ult = this.productos.at(this.productos.length - 1)?.value;
    if (!ult) return;
    const conDatos = n(ult.cantidad) > 0 || String(ult.descripcion ?? '').trim() || !vacio(ult.precio);
    if (conDatos) this.productos.push(this.crearFilaProducto(), { emitEvent: false });
  }

  /** Al escribir la descripción: pone cantidad 1 si está vacía y el precio de lista si el producto está en el catálogo. */
  alEscribirProducto(ev: Event, i: number): void {
    const fila = this.productos.at(i);
    const desc = ((ev.target as HTMLInputElement).value ?? '').trim();

    const prod = this.catalogoProductos().find(p => p.nombre.toLowerCase() === desc.toLowerCase());
    // Solo se liga al catálogo si coincide exacto; escrito a mano va sin producto
    const cambios: { idProducto: number | null; cantidad?: number; precio?: number } = { idProducto: prod?.idProducto ?? null };
    if (!desc) { fila.patchValue(cambios); return; }
    if (!n(fila.get('cantidad')?.value)) cambios.cantidad = 1;
    if (prod && prod.precio > 0 && vacio(fila.get('precio')?.value)) cambios.precio = prod.precio;

    fila.patchValue(cambios);
  }

  /** Importe de una fila (cantidad por precio). */
  importe(fila: AbstractControl): number {
    const v = fila.value ?? {};
    return redondear(n(v.cantidad) * n(v.precio));
  }

  // ==========================================
  // PAGO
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
    if (estatus !== '') this.registroForm.get('disponibilidad')!.setValue(estatus, { emitEvent: false });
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
    const est = this.nombreEstatus(this.registroForm.get('disponibilidad')?.value);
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
    if (this.entregaGuardada) return; // ya mandan los importes del servidor
    const totalPrevio = this.totales.total;
    this.totales = calcularTotales(f.value);

    // Si está marcado como Pagado y el total cambia (productos, descuento, envío), el anticipo sigue al total
    if (this.nombreEstatus(f.get('disponibilidad')!.value) === 'Pagado' && this.totales.total > 0 && this.totales.total !== totalPrevio) {
      f.get('anticipo')!.setValue(this.totales.total, { emitEvent: false });
      this.totales = calcularTotales(f.value);
    }

    const out: Pendiente[] = [];
    const aplicables = this.requeridos.filter(r => this.aplica(r.key));

    for (const r of aplicables) {
      if (f.get(r.key)?.invalid) out.push({ label: r.label, seccion: r.seccion, id: 'f-' + r.key });
    }

    this.productos.controls.forEach((c, i) => {
      if (c.errors?.['cantidad']) out.push({ label: `Producto, fila ${i + 1}: cantidad`, seccion: 'productos', id: `prod-${i}-cantidad` });
      if (c.errors?.['descripcion']) out.push({ label: `Producto, fila ${i + 1}: descripción`, seccion: 'productos', id: `prod-${i}-descripcion` });
      if (c.errors?.['precio']) out.push({ label: `Producto, fila ${i + 1}: precio`, seccion: 'productos', id: `prod-${i}-precio` });
    });

    if (f.hasError('sinProductos')) {
      out.push({ label: 'Agrega al menos un producto', seccion: 'productos', id: 'prod-0-cantidad' });
    }

    if (f.hasError('descuentoMayor')) {
      out.push({ label: 'El descuento es mayor al subtotal', seccion: 'pago', id: 'f-descuento' });
    }

    if (f.hasError('anticipoMayor')) {
      out.push({ label: 'El anticipo es mayor al total', seccion: 'pago', id: 'f-anticipo' });
    }

    if (f.hasError('estatusAnticipo')) {
      out.push({ label: 'El anticipo no coincide con el estatus de pago', seccion: 'pago', id: 'f-anticipo' });
    }

    if (f.get('descuento')?.invalid) out.push({ label: 'Descuento', seccion: 'pago', id: 'f-descuento' });
    if (f.get('envio')?.invalid) out.push({ label: 'Costo de envío', seccion: 'pago', id: 'f-envio' });
    if (f.get('anticipo')?.invalid) out.push({ label: 'Anticipo', seccion: 'pago', id: 'f-anticipo' });

    // En el orden en que aparecen en pantalla, para que "Ir al siguiente" siga el recorrido natural
    out.sort((a, b) => ORDEN_SECCIONES.indexOf(a.seccion) - ORDEN_SECCIONES.indexOf(b.seccion));

    this.faltantes = out;
    const total = aplicables.length + 1; // + productos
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
  // ACCIONES
  // ==========================================

  /** Datos del formulario ya depurados, con los nombres de los catálogos que muestra el PDF. */
  private armarDatos(): any {
    const v = this.registroForm.getRawValue();
    return {
      ...v,
      sucursalSalida: this.nombreSucursal(v.sucursalSalida),
      sucursalEntrega: this.nombreSucursal(v.sucursalEntrega),
      medioVenta: this.mediosVenta().find(m => m.idMedioContacto === v.medioVenta)?.nombre ?? '',
      formaPago: this.formasPago().find(m => m.idMetodo === v.formaPago)?.tipo ?? '',
      disponibilidad: this.nombreEstatus(v.disponibilidad),
      productos: this.productos.value.filter((r: any) => n(r.cantidad) > 0 && String(r.descripcion ?? '').trim()),
      // Montos ya normalizados (el envío queda en 0 si la entrega es en sucursal)
      descuento: this.totales.descuento,
      envio: this.totales.envio,
      anticipo: this.totales.anticipo,
      totales: this.totales
    };
  }

  /** Filas completas del detalle, con la forma que pide la API. */
  private detalle() {
    return this.productos.getRawValue()
      .filter((r: any) => n(r.cantidad) > 0 && String(r.descripcion ?? '').trim())
      .map((r: any) => ({
        idProducto: r.idProducto ?? null,
        descripcion: String(r.descripcion).trim(),
        cantidad: n(r.cantidad),
        precioUnitario: n(r.precio),
      }));
  }

  /** Cuerpo de POST /entregas. No lleva folio, fecha ni importes calculados (RN-04-02). */
  armarEntrega(idCliente: number, idDireccion: number | null) {
    const v = this.registroForm.getRawValue();
    const t = calcularTotales(v);
    return {
      tipoEntrega: v.tipoEntrega,
      fechaEntrega: v.fechaEntrega,
      observaciones: String(v.observaciones ?? '').trim() || null,
      descuento: t.descuento,
      costoEnvio: t.envio,
      tasaIva: TASA_IVA,
      anticipo: t.anticipo,
      idCliente,
      idVendedor: v.vendedor,
      idMedioContacto: v.medioVenta,
      idSucursalSalida: v.sucursalSalida,
      idSucursalEntrega: this.esSucursal ? v.sucursalEntrega : null,
      idDireccion: this.requiereDomicilio ? idDireccion : null,
      idMetodo: v.formaPago,
      idEstatusPago: v.disponibilidad,
      detalle: this.detalle(),
    };
  }

  /** Crea el cliente nuevo si hace falta y devuelve su id. */
  private async asegurarCliente(): Promise<number> {
    const v = this.registroForm.getRawValue();
    if (v.idCliente !== 'nuevo') return v.idCliente;
    // shortcut: si tras un intento fallido se corrigen nombre o correo, se reutiliza el cliente ya creado; editarlo es otra spec
    if (this.clienteCreado == null) {
      const res = await firstValueFrom(this.http.post<Respuesta<Cliente>>(`${API}/clientes`, {
        nombre: String(v.nombre).trim(),
        empresa: String(v.empresa ?? '').trim() || null,
        telefono: v.telefono,
        correo: String(v.correo ?? '').trim() || null,
      }));
      this.clienteCreado = res.datos.idCliente;
    }
    return this.clienteCreado;
  }

  /** Crea la dirección nueva si hace falta y devuelve su id (null si la entrega es en sucursal). */
  private async asegurarDireccion(idCliente: number): Promise<number | null> {
    if (!this.requiereDomicilio) return null;
    const v = this.registroForm.getRawValue();
    if (v.idDireccion !== 'nueva') return v.idDireccion;
    if (this.direccionCreada == null) {
      const res = await firstValueFrom(this.http.post<Respuesta<Direccion>>(`${API}/clientes/${idCliente}/direcciones`, {
        direccion: String(v.direccion).trim(),
        colonia: String(v.colonia).trim(),
        ciudad: String(v.ciudad).trim(),
        cp: v.cp,
        referencias: String(v.referencias ?? '').trim() || null,
      }));
      this.direccionCreada = res.datos.idDireccion;
    }
    return this.direccionCreada;
  }

  async guardar(): Promise<void> {
    if (this.guardando() || this.entregaGuardada) return;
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
    try {
      const idCliente = await this.asegurarCliente();
      const idDireccion = await this.asegurarDireccion(idCliente);
      const res = await firstValueFrom(this.http.post<Respuesta<Entrega>>(`${API}/entregas`, this.armarEntrega(idCliente, idDireccion)));
      this.mostrarGuardada(res.datos);
    } catch {
      // El interceptor ya avisó; el formulario queda como estaba para corregir y reintentar
    } finally {
      this.guardando.set(false);
    }
  }

  /** Folio, fecha e importes oficiales; el formulario queda de solo lectura. */
  private mostrarGuardada(e: Entrega): void {
    this.recordar(this.registroForm.getRawValue());
    this.entregaGuardada = e;
    this.registroForm.patchValue({ folio: e.folio, fecha: e.fecha }, { emitEvent: false });
    this.registroForm.disable({ emitEvent: false });
    this.totales = {
      subtotal: n(e.subtotal), descuento: n(e.descuento), envio: n(e.costoEnvio), iva: n(e.iva),
      total: n(e.total), anticipo: n(e.anticipo), saldo: n(e.saldo),
    };
    this.faltantes = [];
    this.progreso = 100;
    this.guardadoOk = true;
    this.toast.exito(`¡Listo! Entrega ${e.folio} guardada`, 'El servidor confirmó el folio y los importes.');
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

  /** Limpia el formulario para capturar otro, conservando sucursal y vendedor. */
  nuevo(): void {
    this.entregaGuardada = null;
    this.clienteCreado = null;
    this.direccionCreada = null;
    this.registroForm.enable({ emitEvent: false });
    this.productos.clear({ emitEvent: false });
    for (let i = 0; i < FILAS_INICIALES; i++) this.productos.push(this.crearFilaProducto(), { emitEvent: false });

    this.totales = calcularTotales({});
    this.telefonoBuscado = '';
    this.coincidencias.set([]);
    this.direcciones.set([]);
    this.registroForm.reset(this.valoresBase());
    ['folio', 'fecha', 'nombre', 'empresa', 'correo'].forEach(k => this.registroForm.get(k)!.disable({ emitEvent: false }));
    this.actualizarCondicionales();

    this.pdfDatos = null;
    this.intentoEnvio = false;
    this.guardadoOk = false;
    this.recalcular();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Abre la vista previa del PDF. Si faltan datos, muestra los pendientes como en Guardar. */
  imprimir(): void {
    this.intentoEnvio = true;
    this.recalcular();

    if (this.registroForm.invalid) {
      this.registroForm.markAllAsTouched();
      this.avisarFaltantes();
      this.irAlSiguiente();
      return;
    }

    this.pdfDatos = this.armarDatos();
  }

  cerrarPdf(): void {
    this.pdfDatos = null;
  }

  goToMain(): void {
    this.router.navigate(['/seller/main']);
  }

  private fechaISO(d: Date = new Date()): string {
    const p = (x: number) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
}