import { OrdenServicio } from '../../shared/pdf-templates/form-seller-pdf/orden-pdf';
import { EntregaApi } from '../../shared/pdf-templates/delivery-pdf/entrega-pdf';

export type TipoFolio = 'servicio' | 'entrega';
export type Estatus = 'Pendiente' | 'Completada' | 'Cancelada';

export interface Sucursal { idSucursal: number; nombre: string; prefijoFolio: string; }
export interface Producto { idProducto: number; nombre: string; nombreCategoria: string; }
export interface Linea { idProducto: number | null; descripcion: string; cantidad: number; precioUnitario: number; }

/** Una orden de servicio o una entrega, con lo que usa el dashboard. */
export interface Folio {
  tipo: TipoFolio;
  id: number;
  folio: string;
  /** Fecha de creación AAAA-MM-DD: la del filtro de periodo. */
  fecha: string;
  /** Fecha de instalación o de entrega. */
  fechaTrabajo: string;
  sucursal: string;
  vendedor: string;
  idCliente: number;
  ciudad: string | null;
  total: number;
  saldo: number;
  estatus: Estatus;
  metodo: string;
  medio: string;
  tecnicos: string[];
  lineas: Linea[];
}

/** Ciudad del texto que arma la API: "calle, Col. colonia, ciudad, C.P. 00000". */
export function ciudadDe(direccion: string | null): string | null {
  return /, Col\. .+, (.+), C\.P\. \d{5}$/.exec(direccion ?? '')?.[1] ?? null;
}

/** La sucursal de un folio es la del prefijo (TX-0001 → TX). */
function sucursalDe(folio: string, sucursales: Sucursal[]): string {
  const prefijo = folio.split('-')[0];
  return sucursales.find(s => s.prefijoFolio === prefijo)?.nombre ?? 'Sin sucursal';
}

/** Une órdenes y entregas (activas y canceladas) en un solo modelo; no recalcula importes (RN-08-02). */
export function aFolios(ordenes: OrdenServicio[], entregas: EntregaApi[], sucursales: Sucursal[]): Folio[] {
  const estatus = (e: string | undefined): Estatus => (e === 'Completada' || e === 'Cancelada' ? e : 'Pendiente');
  return [
    ...ordenes.map((o): Folio => ({
      tipo: 'servicio', id: o.idOrden, folio: o.folio, fecha: o.fechaCreacion, fechaTrabajo: o.fechaInstalacion,
      sucursal: sucursalDe(o.folio, sucursales), vendedor: o.nombreEmpleado, idCliente: o.idCliente,
      ciudad: ciudadDe(o.direccion), total: Number(o.total), saldo: Number(o.saldo), estatus: estatus(o.estatus),
      metodo: o.metodoPago, medio: o.medioContacto, tecnicos: o.tecnicos.map(t => t.nombre),
      lineas: o.materiales.map(m => ({ idProducto: m.idProducto, descripcion: m.descripcion, cantidad: m.cantidad, precioUnitario: Number(m.precioUnitario) })),
    })),
    ...entregas.map((e): Folio => ({
      tipo: 'entrega', id: e.idEntrega, folio: e.folio, fecha: e.fecha, fechaTrabajo: e.fechaEntrega,
      sucursal: sucursalDe(e.folio, sucursales), vendedor: e.nombreVendedor, idCliente: e.idCliente,
      ciudad: ciudadDe(e.direccion), total: Number(e.total), saldo: Number(e.saldo), estatus: estatus(e.estatus),
      metodo: e.metodoPago, medio: e.medioContacto, tecnicos: [],
      lineas: e.detalle.map(d => ({ idProducto: d.idProducto, descripcion: d.descripcion, cantidad: d.cantidad, precioUnitario: Number(d.precioUnitario) })),
    })),
  ];
}
