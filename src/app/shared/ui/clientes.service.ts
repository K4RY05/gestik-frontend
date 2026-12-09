import { Injectable } from '@angular/core';

export interface ClienteConocido {
  nombre: string;
  empresa?: string;
  telefono: string;
  direccion?: string;
  colonia?: string;
  ciudad?: string;
  cp?: string;
  referencias?: string;
}

/**
 * Clientes ya registrados, para avisar si un teléfono ya existe y ofrecer sus datos.
 * Por ahora vive en memoria (se llena con lo que se guarda en esta sesión).
 * Cuando haya backend: reemplazar por una consulta GET /clientes?telefono=...
 */
@Injectable({ providedIn: 'root' })
export class ClientesService {
  private readonly lista = new Map<string, ClienteConocido>();

  buscarPorTelefono(tel: string | null | undefined): ClienteConocido | null {
    return /^\d{10}$/.test(String(tel ?? '')) ? this.lista.get(String(tel)) ?? null : null;
  }

  recordar(c: ClienteConocido): void {
    if (!/^\d{10}$/.test(c.telefono) || !c.nombre?.trim()) return;
    const previo = this.lista.get(c.telefono) ?? {};
    // Un formato sin dirección (entrega en sucursal) no borra la dirección que ya se conocía
    const limpio = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== '' && v !== null && v !== undefined));
    this.lista.set(c.telefono, { ...previo, ...limpio } as ClienteConocido);
  }
}
