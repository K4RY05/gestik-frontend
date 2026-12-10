import { signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1/gestik';

export interface Cliente { idCliente: number; nombre: string; empresa: string | null; telefono: string; correo: string | null; }
export interface Direccion {
  idDireccion: number; direccion: string; colonia: string; ciudad: string; cp: string; referencias: string | null; idCliente: number;
}
interface Respuesta<T> { mensaje: string; datos: T; }

/** Teléfono, empresa y dirección completa para un PDF: los folios guardados solo traen nombre y dirección en una línea. */
export async function leerClienteYDireccion(http: HttpClient, idCliente: number, idDireccion: number | null) {
  const [cliente, direccion] = await Promise.all([
    firstValueFrom(http.get<Cliente>(`${API}/clientes/${idCliente}`)),
    idDireccion == null ? Promise.resolve(null)
      : firstValueFrom(http.get<Direccion>(`${API}/clientes/${idCliente}/direcciones/${idDireccion}`)),
  ]);
  return { cliente, direccion };
}

/** Controles que necesita la clase; idCliente vale un id, 'nuevo' o ''; idDireccion un id, 'nueva' o ''. */
export function controlesClienteDireccion() {
  return {
    telefono: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    idCliente: ['' as number | 'nuevo' | '', Validators.required],
    nombre: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    empresa: [{ value: '', disabled: true }, Validators.maxLength(100)],
    correo: [{ value: '', disabled: true }, [Validators.email, Validators.maxLength(120)]],
    idDireccion: ['' as number | 'nueva' | ''],
    direccion: [''],
    colonia: [''],
    ciudad: [''],
    cp: [''],
    referencias: ['', Validators.maxLength(250)],
  };
}

/**
 * Cliente buscado por teléfono y su dirección, elegidos o nuevos, sobre los controles de
 * controlesClienteDireccion(). La comparten el formato de entrega y el registro de servicio.
 */
export class ClienteDireccion {
  readonly coincidencias = signal<Cliente[]>([]);
  readonly buscando = signal(false);
  readonly direcciones = signal<Direccion[]>([]);
  private telefonoBuscado = '';
  /** Lo ya creado en un intento anterior: reintentar no lo duplica. */
  private clienteCreado: number | null = null;
  private direccionCreada: number | null = null;

  // Edición del cliente elegido (se corrige su registro) y de la dirección elegida (se guarda como nueva)
  readonly corrigiendoCliente = signal(false);
  readonly editandoDireccion = signal(false);
  /** Folios activos (órdenes y entregas) del cliente que se corrige; null mientras se cuentan. */
  readonly foliosCliente = signal<number | null>(null);
  private clienteOriginal: { nombre: string; empresa: string; correo: string } | null = null;
  /** Lo último enviado con PUT /clientes: reintentar no lo repite. */
  private clienteAplicado = '';
  private direccionOriginal: Direccion | null = null;
  private folios: Promise<{ idCliente: number }[]> | null = null;

  /**
   * @param requiereDireccion si en este momento se pide dirección (la entrega en sucursal no la lleva)
   * @param alCambiarDireccion avisa al formulario para que recalcule sus validaciones
   */
  constructor(
    private readonly form: FormGroup,
    private readonly http: HttpClient,
    private readonly requiereDireccion: () => boolean,
    private readonly alCambiarDireccion: () => void = () => {},
  ) {
    form.get('telefono')!.valueChanges.subscribe(t => this.buscar(String(t ?? '')));
    form.get('idCliente')!.valueChanges.subscribe(id => this.alCambiarCliente(id));
    form.get('idDireccion')!.valueChanges.subscribe(id => this.alElegirDireccion(id));
  }

  get clienteNuevo(): boolean { return this.form.get('idCliente')?.value === 'nuevo'; }
  get direccionNueva(): boolean { return this.form.get('idDireccion')?.value === 'nueva'; }

  /** Cliente elegido de la lista (null si es nuevo o aún no se elige). */
  get clienteElegido(): Cliente | null {
    const id = this.form.get('idCliente')?.value;
    return this.coincidencias().find(c => c.idCliente === id) ?? null;
  }

  /** Requeridos de la dirección según el momento: solo se pide lo que se ve. */
  actualizarValidadores(): void {
    const req = (key: string, on: boolean, extra: ValidatorFn[] = []) => {
      const c = this.form.get(key)!;
      c.setValidators(on ? [Validators.required, ...extra] : null);
      c.updateValueAndValidity({ emitEvent: false });
    };
    const pide = this.requiereDireccion();
    const nueva = pide && (this.direccionNueva || this.editandoDireccion());
    req('idDireccion', pide);
    req('direccion', nueva, [Validators.maxLength(150)]);
    req('colonia', nueva, [Validators.maxLength(75)]);
    req('ciudad', nueva, [Validators.maxLength(75)]);
    req('cp', nueva, [Validators.pattern(/^\d{5}$/)]);
  }

  /** Si un control de cliente o dirección cuenta como pendiente; null si no es de esta clase. */
  aplica(key: string): boolean | null {
    if (key === 'idDireccion') return this.requiereDireccion();
    if (['direccion', 'colonia', 'ciudad', 'cp'].includes(key)) {
      return this.requiereDireccion() && (this.direccionNueva || this.editandoDireccion());
    }
    if (['nombre', 'correo'].includes(key)) return this.clienteNuevo || this.corrigiendoCliente();
    return null;
  }

  /** "Es otro cliente": se captura uno nuevo con el mismo teléfono. */
  otroCliente(): void {
    this.form.get('idCliente')!.setValue('nuevo');
  }

  /** «Corregir datos»: nombre, empresa y correo del cliente elegido; cuenta a cuántos folios afecta. */
  corregirCliente(): void {
    const c = this.clienteElegido;
    if (!c) return;
    this.clienteOriginal = { nombre: c.nombre, empresa: c.empresa ?? '', correo: c.correo ?? '' };
    this.form.patchValue(this.clienteOriginal, { emitEvent: false });
    ['nombre', 'empresa', 'correo'].forEach(k => this.form.get(k)!.enable({ emitEvent: false }));
    this.corrigiendoCliente.set(true);
    this.alCambiarDireccion();
    this.contarFolios(c.idCliente);
  }

  cancelarCorreccionCliente(): void {
    if (this.clienteOriginal) this.form.patchValue(this.clienteOriginal, { emitEvent: false });
    ['nombre', 'empresa', 'correo'].forEach(k => this.form.get(k)!.disable({ emitEvent: false }));
    this.corrigiendoCliente.set(false);
    this.alCambiarDireccion();
  }

  /** «Editar dirección»: los campos ya traen la elegida; si algo cambia se guarda como dirección nueva. */
  editarDireccion(): void {
    const id = this.form.get('idDireccion')!.value;
    this.direccionOriginal = this.direcciones().find(d => d.idDireccion === id) ?? null;
    if (!this.direccionOriginal) return;
    this.editandoDireccion.set(true);
    this.actualizarValidadores();
    this.alCambiarDireccion();
  }

  cancelarEdicionDireccion(): void {
    const d = this.direccionOriginal;
    if (d) {
      this.form.patchValue({ direccion: d.direccion, colonia: d.colonia, ciudad: d.ciudad, cp: d.cp, referencias: d.referencias ?? '' },
        { emitEvent: false });
    }
    this.editandoDireccion.set(false);
    this.direccionCreada = null;
    this.actualizarValidadores();
    this.alCambiarDireccion();
  }

  /** Órdenes y entregas activas del cliente; las listas se piden una sola vez por formulario. */
  private async contarFolios(idCliente: number): Promise<void> {
    this.foliosCliente.set(null);
    this.folios ??= Promise.all([
      firstValueFrom(this.http.get<{ idCliente: number }[]>(`${API}/ordenes-servicio`)),
      firstValueFrom(this.http.get<{ idCliente: number }[]>(`${API}/entregas`)),
    ]).then(([o, e]) => [...o, ...e]);
    try {
      const lista = await this.folios;
      if (this.form.get('idCliente')!.value === idCliente) this.foliosCliente.set(lista.filter(f => f.idCliente === idCliente).length);
    } catch {
      this.folios = null; // El interceptor ya avisó; se puede volver a intentar
    }
  }

  /**
   * Para editar un folio: deja elegidos el cliente y la dirección guardados sin disparar la búsqueda
   * ni limpiar campos. Si la dirección ya no está activa, queda por elegir.
   */
  async precargar(telefono: string, cliente: Cliente, idDireccion: number | null): Promise<void> {
    const f = this.form;
    this.telefonoBuscado = telefono;
    f.get('telefono')!.setValue(telefono, { emitEvent: false });
    const [lista, direcciones] = await Promise.all([
      firstValueFrom(this.http.get<Cliente[]>(`${API}/clientes`, { params: { telefono } })),
      firstValueFrom(this.http.get<Direccion[]>(`${API}/clientes/${cliente.idCliente}/direcciones`)),
    ]);
    this.coincidencias.set(lista.some(c => c.idCliente === cliente.idCliente) ? lista : [cliente, ...lista]);
    f.get('idCliente')!.setValue(cliente.idCliente, { emitEvent: false });
    ['nombre', 'empresa', 'correo'].forEach(k => f.get(k)!.disable({ emitEvent: false }));
    f.patchValue({ nombre: cliente.nombre, empresa: cliente.empresa ?? '', correo: cliente.correo ?? '' }, { emitEvent: false });
    this.direcciones.set(direcciones);
    const activa = direcciones.some(d => d.idDireccion === idDireccion);
    f.get('idDireccion')!.setValue(activa ? idDireccion : '', { emitEvent: false });
    this.alElegirDireccion(activa ? idDireccion : '');
  }

  /** Texto corto de una dirección para elegirla. */
  textoDireccion(d: Direccion): string {
    return `${d.direccion}, ${d.colonia}, ${d.ciudad}, C.P. ${d.cp}`;
  }

  /** Crea lo que falte (cliente y dirección nuevos) y devuelve sus ids; idDireccion es null si no se pide. */
  async asegurar(): Promise<{ idCliente: number; idDireccion: number | null }> {
    const idCliente = await this.asegurarCliente();
    return { idCliente, idDireccion: await this.asegurarDireccion(idCliente) };
  }

  /** Para "Capturar otro": olvida búsquedas y lo creado. Llamar antes del reset del formulario. */
  reiniciar(): void {
    this.telefonoBuscado = '';
    this.clienteCreado = null;
    this.direccionCreada = null;
    this.clienteAplicado = '';
    this.corrigiendoCliente.set(false);
    this.editandoDireccion.set(false);
    this.coincidencias.set([]);
    this.direcciones.set([]);
  }

  /** Tras el reset, el cliente vuelve a estar sin capturar. */
  bloquearDatosCliente(): void {
    ['nombre', 'empresa', 'correo'].forEach(k => this.form.get(k)!.disable({ emitEvent: false }));
  }

  /** Con 10 dígitos busca al cliente; si el teléfono cambia, suelta al cliente elegido. */
  private async buscar(telefono: string): Promise<void> {
    if (telefono === this.telefonoBuscado) return;
    this.telefonoBuscado = telefono;
    this.coincidencias.set([]);
    this.form.get('idCliente')!.setValue('');
    if (!/^\d{10}$/.test(telefono)) return;

    this.buscando.set(true);
    try {
      const lista = await firstValueFrom(this.http.get<Cliente[]>(`${API}/clientes`, { params: { telefono } }));
      if (telefono !== this.telefonoBuscado) return; // ya escribieron otro
      this.coincidencias.set(lista);
      if (!lista.length) this.form.get('idCliente')!.setValue('nuevo');
    } catch {
      // El aviso lo pone el interceptor; se puede capturar como cliente nuevo
      if (telefono === this.telefonoBuscado) this.form.get('idCliente')!.setValue('nuevo');
    } finally {
      this.buscando.set(false);
    }
  }

  private async alCambiarCliente(id: unknown): Promise<void> {
    const f = this.form;
    this.clienteCreado = null;
    this.corrigiendoCliente.set(false);
    this.clienteAplicado = '';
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
  private alElegirDireccion(id: unknown): void {
    this.direccionCreada = null;
    this.editandoDireccion.set(false);
    const d = this.direcciones().find(x => x.idDireccion === id);
    this.form.patchValue({
      direccion: d?.direccion ?? '', colonia: d?.colonia ?? '', ciudad: d?.ciudad ?? '',
      cp: d?.cp ?? '', referencias: d?.referencias ?? '',
    }, { emitEvent: false });
    this.actualizarValidadores();
    this.alCambiarDireccion();
  }

  private async asegurarCliente(): Promise<number> {
    const v = this.form.getRawValue();
    if (v.idCliente !== 'nuevo') {
      if (this.corrigiendoCliente()) await this.aplicarCorreccionCliente(v);
      return v.idCliente;
    }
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

  /** PUT /clientes/{id} con el mismo teléfono, solo si algo cambió y no se envió ya igual. */
  private async aplicarCorreccionCliente(v: any): Promise<void> {
    const cuerpo = {
      nombre: String(v.nombre).trim(),
      empresa: String(v.empresa ?? '').trim() || null,
      telefono: this.clienteElegido?.telefono ?? v.telefono,
      correo: String(v.correo ?? '').trim() || null,
    };
    const o = this.clienteOriginal;
    const igual = o && cuerpo.nombre === o.nombre.trim() && (cuerpo.empresa ?? '') === o.empresa.trim() && (cuerpo.correo ?? '') === o.correo.trim();
    const clave = JSON.stringify(cuerpo);
    if (igual || clave === this.clienteAplicado) return;
    const res = await firstValueFrom(this.http.put<Respuesta<Cliente>>(`${API}/clientes/${v.idCliente}`, cuerpo));
    this.clienteAplicado = clave;
    this.coincidencias.update(l => l.map(c => (c.idCliente === res.datos.idCliente ? res.datos : c)));
  }

  /** La dirección editada solo se crea si difiere de la original. */
  private direccionSinCambios(v: any): boolean {
    const d = this.direccionOriginal;
    const t = (x: unknown) => String(x ?? '').trim();
    return !!d && t(v.direccion) === t(d.direccion) && t(v.colonia) === t(d.colonia) && t(v.ciudad) === t(d.ciudad)
      && t(v.cp) === t(d.cp) && t(v.referencias) === t(d.referencias);
  }

  private async asegurarDireccion(idCliente: number): Promise<number | null> {
    if (!this.requiereDireccion()) return null;
    const v = this.form.getRawValue();
    const editada = this.editandoDireccion() && !this.direccionSinCambios(v);
    if (v.idDireccion !== 'nueva' && !editada) return v.idDireccion;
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
}
