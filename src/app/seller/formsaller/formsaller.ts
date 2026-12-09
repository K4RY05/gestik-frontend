import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators,
  AbstractControl, ValidationErrors
} from '@angular/forms';
import { Navbar } from '../../shared/navbar/navbar';
import { Footer } from '../../shared/footer/footer';
import { Router } from '@angular/router';
import  { FormSellerPdf } from '../../shared/pdf-templates/form-seller-pdf/form-seller-pdf';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { esperarRespuesta } from '../../shared/ui/espera';
import { mensajeAmable } from '../../shared/ui/mensajes';
import { Numero } from '../../shared/ui/numero';
import { Dialogo } from '../../shared/ui/dialogo';
import { ConfirmarService } from '../../shared/ui/confirmar/confirmar.service';
import { ClientesService, ClienteConocido } from '../../shared/ui/clientes.service';
import { buscarCP, DatosCP } from '../../shared/ui/codigos-postales';
import { avisoFecha, fechaClara, fechaLarga } from '../../shared/ui/fecha-clara';
import {
  Borrador, ConCaptura, borrarBorrador, guardarBorrador, leerBorrador, restaurarFormulario
} from '../../shared/ui/borrador';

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

const n = (v: unknown): number => Number(v) || 0;
const redondear = (x: number): number => Math.round(x * 100) / 100;
const FILAS_INICIALES = 1;
const CLAVE_BORRADOR = 'borrador.servicio';
const pesos = (x: number): string =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(x);

// ==========================================
// CÁLCULO DE TOTALES
// ==========================================

/** Subtotal, IVA, total, anticipo y saldo a partir del valor del formulario (los soportes van sin IVA). */
function calcularTotales(v: any): Totales {
  const suma = (filas: any[], f: (r: any) => number) => (filas ?? []).reduce((s, r) => s + f(r ?? {}), 0);

  const baseServicio = suma(v?.datosServicio, r => n(r.muroFirme) + n(r.plafonFalso) + n(r.techo) + n(r.desmontaje));
  const baseMaterial = suma(v?.materiales, r => n(r.cantidad) * n(r.precioUnitario));
  const baseSoportes = suma(v?.soportes, r => n(r.cantidad) * n(r.precioUnitario));

  const subtotal = redondear(baseServicio + baseMaterial + baseSoportes);
  const iva = redondear(baseServicio * n(v?.ivaServicio) / 100 + baseMaterial * n(v?.ivaMaterial) / 100);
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

/** Fila de material/soporte: una fila vacía es válida; una a medias no. */
function validarFilaLinea(g: AbstractControl): ValidationErrors | null {
  const v = g.value ?? {};
  const cant = n(v.cantidad);
  const precio = n(v.precioUnitario);
  const desc = String(v.descripcion ?? '').trim();
  if (!cant && !precio && !desc) return null;

  const err: ValidationErrors = {};
  if (!desc) err['descripcion'] = true;
  if (cant <= 0) err['cantidad'] = true;
  if (precio <= 0) err['precioUnitario'] = true;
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

/** El estatus de pago debe coincidir con el anticipo. */
function validarEstatus(f: AbstractControl): ValidationErrors | null {
  const t = calcularTotales(f.value);
  if (t.total <= 0) return null;
  const est = f.value?.estatus;
  const mal =
    (est === 'Pagado' && t.anticipo < t.total) ||
    (est === 'Falta por pagar' && !(t.anticipo > 0 && t.anticipo < t.total)) ||
    (est === 'Sin pagar' && t.anticipo > 0);
  return mal ? { estatusAnticipo: true } : null;
}

@Component({
  selector: 'app-formsaller',
  standalone: true,
  imports: [CommonModule, Navbar, Footer, ReactiveFormsModule, FormSellerPdf, Numero, Dialogo],
  styleUrl: './formsaller.css',
  templateUrl: './formsaller.html',
})
export class Formsaller implements OnInit, ConCaptura {
  registroForm!: FormGroup;

  intentoEnvio = false;
  guardadoOk = false;
  /** true mientras se guarda: el botón muestra "Guardando…" y no admite doble clic. */
  readonly guardando = signal(false);
  private readonly toast = inject(ToastService);
  private readonly confirmar = inject(ConfirmarService);
  private readonly clientes = inject(ClientesService);

  /** Ventana de revisión antes de guardar. */
  revisando = false;
  /** Borrador encontrado al entrar (captura anterior que no se guardó). */
  borradorPendiente: Borrador | null = null;
  /** Aviso de un cambio automático entre estatus de pago y anticipo. */
  avisoPago = '';
  /** Cliente ya registrado con el teléfono capturado. */
  clienteEncontrado: ClienteConocido | null = null;
  private telefonoIgnorado = '';
  /** Datos del código postal capturado (colonias sugeridas). */
  datosCP: DatosCP | null = null;
  private temporizadorBorrador: ReturnType<typeof setTimeout> | null = null;

  faltantes: Pendiente[] = [];
  progreso = 0;
  totales: Totales = calcularTotales({});

  readonly hoy = this.fechaISO();
  verPdf = false;
  datosPdf: any = null;

abrirPdf(): void {
  this.intentoEnvio = true;
  this.recalcular();
  if (this.registroForm.invalid) {
    this.registroForm.markAllAsTouched();
    this.avisarFaltantes();
    this.irAlSiguiente();
    return;
  }
  this.datosPdf = { ...this.registroForm.getRawValue(), totales: this.totales };
  this.verPdf = true;
}

  // Catálogos
  listaEmpleados = [
    { id: 1, nombre: 'Sin Asignar' },
    { id: 2, nombre: 'Carlos Ruiz' },
    { id: 3, nombre: 'Ana Gómez' }
  ];
  readonly mediosContacto = ['WhatsApp', 'Facebook', 'Llamada','Mostrador'];
  readonly horas = this.generarHoras(9 * 60 + 30, 18 * 60, 30); 
  readonly estatusOpc = ['Pagado', 'Falta por pagar', 'Sin pagar'];
  readonly disponibilidadOpc = ['Llevar y cobrar soporte', 'Llevar soporte', 'Cliente cuenta con soporte'];
  readonly formasPago = ['Efectivo', 'Transferencia', 'Tarjeta de crédito', 'Tarjeta de débito'];
  readonly ivaOpc = [{ v: 16, t: '16%' }, { v: 0, t: 'Sin IVA' }];

  /** Sugerencias para la descripción de material (se puede escribir otra). EJEMPLOS: reemplazar por tu catálogo real. */
  readonly catalogoMateriales = [
    'Cable HDMI',
    'Cable de corriente',
    'Tornillería y taquetes',
    'Canaleta',
    'Extensión eléctrica'
  ];

  // Campos obligatorios (para el resumen de pendientes y el progreso)
  // La fecha de creación no va aquí: se asigna sola y está bloqueada.
  private readonly requeridos: { key: string; label: string; seccion: Seccion }[] = [
    { key: 'medioContacto', label: 'Medio de contacto', seccion: 'orden' },
    { key: 'empleadoResponsable', label: 'Empleado responsable', seccion: 'orden' },
    { key: 'fechaInstalacion', label: 'Fecha de instalación', seccion: 'orden' },
    { key: 'horaInstalacion', label: 'Hora de instalación', seccion: 'orden' },
    { key: 'estatus', label: 'Estatus', seccion: 'orden' },
    { key: 'nombre', label: 'Nombre del cliente', seccion: 'cliente' },
    { key: 'telefono', label: 'Teléfono', seccion: 'cliente' },
    { key: 'direccion', label: 'Dirección', seccion: 'cliente' },
    { key: 'colonia', label: 'Colonia', seccion: 'cliente' },
    { key: 'ciudad', label: 'Ciudad o alcaldía', seccion: 'cliente' },
    { key: 'cp', label: 'Código postal', seccion: 'cliente' },
    { key: 'formaPago', label: 'Forma de pago', seccion: 'cierre' }
  ];

  constructor(private fb: FormBuilder, private router: Router) {}

  ngOnInit(): void {
    this.registroForm = this.fb.group({
      // Orden de servicio
      folio: [{ value: 'Nuevo', disabled: true }],
      fecha: [{ value: this.hoy, disabled: true }],
      medioContacto: ['', Validators.required],
      empleadoResponsable: ['', Validators.required],
      fechaInstalacion: ['', Validators.required],
      horaInstalacion: ['', Validators.required],
      estatus: ['Sin pagar', Validators.required],

      // Cliente
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      empresa: [''],
      telefono: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
      direccion: ['', Validators.required],
      colonia: ['', Validators.required],
      ciudad: ['', Validators.required],
      cp: ['', [Validators.required, Validators.pattern(/^\d{5}$/)]],
      referencias: [''],

      // Tablas dinámicas
      datosServicio: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaServicio())),
      materiales: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaMaterial())),
      soportes: this.fb.array(Array.from({ length: FILAS_INICIALES }, () => this.crearFilaSoporte())),
      disponibilidad: [''],

      // IVA (servicio y material; los soportes van sin IVA)
      ivaServicio: [0],
      ivaMaterial: [0],

      // Cierre
      observaciones: [''],
      formaPago: ['', Validators.required],
      anticipo: [null as number | null, Validators.min(0)],
      instaladores: this.fb.array([this.fb.control('', Validators.required)])
    }, { validators: [validarConceptos, validarAnticipo, validarEstatus] });

    // Estatus y anticipo van ligados en los dos sentidos
    this.registroForm.get('estatus')!.valueChanges.subscribe(v => { this.avisoPago = ''; this.anticipoDesdeEstatus(v); });
    this.registroForm.get('anticipo')!.valueChanges.subscribe(v => { this.avisoPago = ''; this.estatusDesdeAnticipo(n(v)); });

    this.registroForm.get('telefono')!.valueChanges.subscribe(v => this.revisarTelefono(v));
    this.registroForm.get('cp')!.valueChanges.subscribe(v => this.revisarCP(v));

    this.registroForm.valueChanges.subscribe(() => {
      this.recalcular();
      this.programarBorrador();
    });
    this.recalcular();

    this.borradorPendiente = leerBorrador(CLAVE_BORRADOR);
  }

  // ==========================================
  // BORRADOR Y SALIDA SIN GUARDAR
  // ==========================================
  /** Guarda la captura en este equipo un momento después de cada cambio. */
  private programarBorrador(): void {
    if (!this.registroForm.dirty || this.guardadoOk) return;
    if (this.temporizadorBorrador) clearTimeout(this.temporizadorBorrador);
    this.temporizadorBorrador = setTimeout(() => this.guardarBorradorYa(), 600);
  }

  private guardarBorradorYa(): void {
    if (this.temporizadorBorrador) clearTimeout(this.temporizadorBorrador);
    this.temporizadorBorrador = null;
    if (this.registroForm.dirty && !this.guardadoOk) guardarBorrador(CLAVE_BORRADOR, this.registroForm.getRawValue());
  }

  get fechaBorrador(): string {
    const d = this.borradorPendiente ? new Date(this.borradorPendiente.fecha) : null;
    if (!d || isNaN(d.getTime())) return '';
    const hora = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    return `${fechaClara(d)} a las ${hora}`;
  }

  recuperarBorrador(): void {
    const b = this.borradorPendiente;
    if (!b) return;
    const { folio, fecha, ...valor } = b.valor ?? {};
    restaurarFormulario(this.registroForm, valor, {
      datosServicio: () => this.crearFilaServicio(),
      materiales: () => this.crearFilaMaterial(),
      soportes: () => this.crearFilaSoporte(),
      instaladores: () => this.fb.control('', Validators.required),
    });
    this.borradorPendiente = null;
    this.recalcular();
    this.avisoPago = '';
    this.toast.info('Captura recuperada', 'Revisa los datos antes de guardar.');
  }

  descartarBorrador(): void {
    borrarBorrador(CLAVE_BORRADOR);
    this.borradorPendiente = null;
  }

  /** Lo usa la ruta antes de salir de la pantalla. */
  puedeSalir(): boolean | Promise<boolean> {
    if (!this.registroForm.dirty || this.guardadoOk) return true;
    this.guardarBorradorYa();
    return this.confirmar.preguntar({
      titulo: '¿Salir sin guardar el registro?',
      detalle: 'Lo que capturaste se queda como borrador en este equipo. Podrás recuperarlo cuando vuelvas a abrir el registro de servicio.',
      si: 'Salir sin guardar',
      no: 'Seguir capturando',
    });
  }

  /** Avisa antes de cerrar o recargar la pestaña con una captura sin guardar. */
  @HostListener('window:beforeunload', ['$event'])
  antesDeCerrar(ev: BeforeUnloadEvent): void {
    if (this.registroForm?.dirty && !this.guardadoOk) {
      this.guardarBorradorYa();
      ev.preventDefault();
      ev.returnValue = '';
    }
  }

  // ==========================================
  // AYUDAS DE CAPTURA: CLIENTE, C.P. Y FECHAS
  // ==========================================
  private revisarTelefono(tel: string): void {
    const c = this.clientes.buscarPorTelefono(tel);
    const nombre = String(this.registroForm.get('nombre')?.value ?? '').trim().toLowerCase();
    this.clienteEncontrado = c && tel !== this.telefonoIgnorado && c.nombre.trim().toLowerCase() !== nombre ? c : null;
  }

  usarCliente(): void {
    const c = this.clienteEncontrado;
    if (!c) return;
    const { telefono, ...datos } = c;
    this.registroForm.patchValue(datos);
    this.clienteEncontrado = null;
    this.toast.info('Datos del cliente cargados', 'Revisa que la dirección siga siendo la misma.');
  }

  ignorarCliente(): void {
    this.telefonoIgnorado = this.registroForm.get('telefono')?.value ?? '';
    this.clienteEncontrado = null;
  }

  private revisarCP(cp: string): void {
    this.datosCP = buscarCP(cp);
    if (!this.datosCP) return;
    const ciudad = this.registroForm.get('ciudad')!;
    const colonia = this.registroForm.get('colonia')!;
    if (!ciudad.value) ciudad.setValue(this.datosCP.ciudad);
    if (!colonia.value && this.datosCP.colonias.length === 1) colonia.setValue(this.datosCP.colonias[0]);
  }

  get fechaInstalacionLarga(): string { return fechaLarga(this.registroForm.get('fechaInstalacion')?.value); }
  get avisoFechaInstalacion(): string { return avisoFecha(this.registroForm.get('fechaInstalacion')?.value); }

  nombreEmpleado(id: unknown): string {
    return this.listaEmpleados.find(e => String(e.id) === String(id))?.nombre ?? '';
  }

  get nombresInstaladores(): string {
    return this.instaladores.value.map((id: unknown) => this.nombreEmpleado(id)).filter(Boolean).join(', ');
  }

  horaTexto(v: string): string {
    return this.horas.find(h => h.v === v)?.t ?? '';
  }

  // ==========================================
  // GETTERS
  // ==========================================
  get datosServicio(): FormArray { return this.registroForm.get('datosServicio') as FormArray; }
  get materiales(): FormArray { return this.registroForm.get('materiales') as FormArray; }
  get soportes(): FormArray { return this.registroForm.get('soportes') as FormArray; }
  get instaladores(): FormArray { return this.registroForm.get('instaladores') as FormArray; }

  private sumaTotales(arr: FormArray): number {
    return arr.controls.reduce((acc, c) => acc + n(c.get('total')?.value), 0);
  }

  private totalesSeccion(arr: FormArray, ivaKey: string) {
    const base = this.sumaTotales(arr);
    const iva = base * (n(this.registroForm.get(ivaKey)?.value) / 100);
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

  private crearFilaLinea(): FormGroup {
    const fila = this.fb.group({
      cantidad: [null as number | null],
      descripcion: [''],
      precioUnitario: [null as number | null],
      total: [{ value: 0, disabled: true }]
    }, { validators: validarFilaLinea });

    fila.valueChanges.subscribe(v => {
      fila.get('total')?.setValue(n(v.cantidad) * n(v.precioUnitario), { emitEvent: false });
    });
    return fila;
  }

  crearFilaMaterial(): FormGroup { return this.crearFilaLinea(); }
  crearFilaSoporte(): FormGroup { return this.crearFilaLinea(); }

  /** Agrega una fila y lleva el cursor a su primer dato. */
  private agregar(arr: FormArray, ctrl: AbstractControl, idPrimerCampo: (i: number) => string): void {
    arr.push(ctrl);
    this.registroForm.markAsDirty();
    const i = arr.length - 1;
    setTimeout(() => document.getElementById(idPrimerCampo(i))?.focus());
  }

  addFilaServicio(): void { this.agregar(this.datosServicio, this.crearFilaServicio(), i => `svc-${i}-tamanoPantallas`); }
  addFilaMaterial(): void { this.agregar(this.materiales, this.crearFilaMaterial(), i => `mat-${i}-cantidad`); }
  addFilaSoporte(): void { this.agregar(this.soportes, this.crearFilaSoporte(), i => `sop-${i}-cantidad`); }
  addInstalador(): void { this.agregar(this.instaladores, this.fb.control('', Validators.required), i => `f-instalador-${i}`); }

  /** Quita una fila. Si tenía datos, ofrece "Deshacer" durante unos segundos. */
  private quitar(arr: FormArray, i: number, nombre: string): void {
    if (arr.length <= 1) return;
    const ctrl = arr.at(i);
    const v = ctrl.value;
    const conDatos = typeof v === 'object' && v !== null
      ? Object.entries(v).some(([k, x]) => k !== 'total' && x !== null && x !== '' && x !== 0)
      : v !== '' && v !== null;
    arr.removeAt(i);
    this.registroForm.markAsDirty();
    if (conDatos) {
      this.toast.info(`${nombre} quitado`, undefined, {
        texto: 'Deshacer',
        fn: () => arr.insert(Math.min(i, arr.length), ctrl),
      });
    }
  }

  removeFilaServicio(i: number): void { this.quitar(this.datosServicio, i, 'Servicio'); }
  removeFilaMaterial(i: number): void { this.quitar(this.materiales, i, 'Material'); }
  removeFilaSoporte(i: number): void { this.quitar(this.soportes, i, 'Soporte'); }
  removeInstalador(i: number): void { this.quitar(this.instaladores, i, 'Instalador'); }

  // ==========================================
  // PAGO: ESTATUS LIGADO AL ANTICIPO
  // ==========================================
  /** Marca el total como pagado. */
  cobrarTodo(): void {
    const c = this.registroForm.get('anticipo')!;
    c.setValue(this.totales.total || null);
    c.markAsTouched();
    c.markAsDirty();
  }

  /** Al cambiar el anticipo se actualiza el estatus. */
  private estatusDesdeAnticipo(anticipo: number): void {
    const total = this.totales.total;
    if (total <= 0) return;
    const estatus = anticipo >= total ? 'Pagado' : anticipo > 0 ? 'Falta por pagar' : 'Sin pagar';
    const c = this.registroForm.get('estatus')!;
    if (c.value !== estatus) this.avisoPago = `El estatus de pago cambió a "${estatus}" según el anticipo.`;
    c.setValue(estatus, { emitEvent: false });
  }

  /** Al elegir el estatus se ajusta el anticipo. */
  private anticipoDesdeEstatus(estatus: string): void {
    const anticipo = this.registroForm.get('anticipo')!;
    const total = this.totales.total;

    if (estatus === 'Pagado') {
      anticipo.setValue(total > 0 ? total : null, { emitEvent: false });
      this.avisoPago = total > 0
        ? `El anticipo cambió a ${pesos(total)} porque marcaste "Pagado".`
        : 'Cuando captures los servicios, el anticipo se igualará al total porque marcaste "Pagado".';
    } else if (estatus === 'Sin pagar') {
      if (n(anticipo.value) > 0) this.avisoPago = 'Se borró el anticipo porque marcaste "Sin pagar".';
      anticipo.setValue(null, { emitEvent: false });
    } else if (estatus === 'Falta por pagar') {
      const a = n(anticipo.value);
      if (a <= 0 || (total > 0 && a >= total)) {
        anticipo.setValue(null, { emitEvent: false });
        this.avisoPago = 'Escribe en "Anticipo / pagado" cuánto pagó el cliente.';
        this.irA('f-anticipo'); // para que capture cuánto pagó
      }
    }
  }

  /** Texto de ayuda cuando el anticipo no cuadra con el estatus. */
  get mensajeEstatus(): string {
    const est = this.registroForm.get('estatus')?.value;
    if (est === 'Falta por pagar') return 'Captura cuánto pagó el cliente (menos que el total).';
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

  invalidoCtrl(c: AbstractControl): boolean {
    return c.invalid && (c.touched || this.intentoEnvio);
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
    if (f.get('estatus')!.value === 'Pagado' && this.totales.total > 0 && this.totales.total !== totalPrevio) {
      f.get('anticipo')!.setValue(this.totales.total, { emitEvent: false });
      this.totales = calcularTotales(f.value);
      this.avisoPago = `El anticipo cambió a ${pesos(this.totales.total)} para seguir igual al total (está marcado "Pagado").`;
    }

    const out: Pendiente[] = [];

    for (const r of this.requeridos) {
      if (f.get(r.key)?.invalid) out.push({ label: r.label, seccion: r.seccion, id: 'f-' + r.key });
    }

    this.instaladores.controls.forEach((c, i) => {
      if (c.invalid) out.push({ label: `Instalador ${i + 1}`, seccion: 'cierre', id: `f-instalador-${i}` });
    });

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
    const total = this.requeridos.length + 2; // + instaladores + conceptos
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
    if (this.guardando()) return;
    this.intentoEnvio = true;
    this.guardadoOk = false;
    this.recalcular();

    if (this.registroForm.invalid) {
      this.registroForm.markAllAsTouched();
      this.avisarFaltantes();
      this.irAlSiguiente();
      return;
    }

    // Antes de guardar se muestra un resumen para revisar los datos importantes
    this.revisando = true;
  }

  cerrarRevision(): void {
    if (!this.guardando()) this.revisando = false;
  }

  /** Guarda después de que el usuario revisó el resumen. */
  async confirmarGuardar(): Promise<void> {
    if (this.guardando() || this.registroForm.invalid) return;

    // getRawValue incluye la fecha de creación (bloqueada) y los totales de cada fila
    const datosFinales = { ...this.registroForm.getRawValue(), totales: this.totales };
    this.guardando.set(true);
    console.log('Datos listos para enviar a la base de datos:', datosFinales);
    await esperarRespuesta();
    this.guardando.set(false);
    this.revisando = false;
    this.guardadoOk = true;
    this.registroForm.markAsPristine();
    borrarBorrador(CLAVE_BORRADOR);
    this.clientes.recordar(datosFinales);
    this.toast.exito('Registro guardado', 'El registro de servicio quedó guardado correctamente.');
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