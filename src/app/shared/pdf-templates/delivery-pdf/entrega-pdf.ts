import type { Cliente, Direccion } from '../../../seller/cliente-direccion';

/** Entrega tal como la devuelve la API (EntregaDTO). */
export interface EntregaApi {
  idEntrega: number;
  folio: string;
  fecha: string;
  tipoEntrega: string;
  fechaEntrega: string;
  observaciones: string | null;
  subtotal: number;
  descuento: number;
  costoEnvio: number;
  tasaIva: number;
  iva: number;
  total: number;
  anticipo: number;
  saldo: number;
  idCliente: number;
  nombreCliente: string;
  idVendedor: number;
  nombreVendedor: string;
  idMedioContacto: number;
  medioContacto: string;
  idSucursalSalida: number;
  sucursalSalida: string;
  idSucursalEntrega: number | null;
  sucursalEntrega: string | null;
  idDireccion: number | null;
  direccion: string | null;
  idMetodo: number;
  metodoPago: string;
  idEstatusPago: number;
  estatusPago: string;
  detalle: { idProducto: number | null; descripcion: string; cantidad: number; precioUnitario: number }[];
  /** Pendiente, Completada (con comprobante) o Cancelada; lo calcula la API (spec 17 del backend). */
  estatus?: string;
}

/**
 * Datos del formato de entrega a partir de lo que guardó el servidor. El cliente y la dirección
 * completos se piden aparte; el vendedor va por id y se nombra con el input empleados del PDF.
 */
export function entregaAPdf(e: EntregaApi, cliente?: Cliente | null, dir?: Direccion | null) {
  return {
    folio: e.folio,
    fecha: e.fecha,
    fechaEntrega: e.fechaEntrega,
    tipoEntrega: e.tipoEntrega,
    observaciones: e.observaciones ?? '',
    nombre: cliente?.nombre ?? e.nombreCliente,
    empresa: cliente?.empresa ?? '',
    telefono: cliente?.telefono ?? '',
    direccion: dir?.direccion ?? e.direccion ?? '',
    colonia: dir?.colonia ?? '',
    ciudad: dir?.ciudad ?? '',
    cp: dir?.cp ?? '',
    referencias: dir?.referencias ?? '',
    sucursalSalida: e.sucursalSalida,
    sucursalEntrega: e.sucursalEntrega ?? '',
    medioVenta: e.medioContacto,
    formaPago: e.metodoPago,
    disponibilidad: e.estatusPago,
    vendedor: e.idVendedor,
    productos: e.detalle.map(d => ({ cantidad: d.cantidad, descripcion: d.descripcion, precio: d.precioUnitario })),
    descuento: Number(e.descuento),
    envio: Number(e.costoEnvio),
    anticipo: Number(e.anticipo),
    totales: {
      subtotal: Number(e.subtotal), descuento: Number(e.descuento), envio: Number(e.costoEnvio), iva: Number(e.iva),
      total: Number(e.total), anticipo: Number(e.anticipo), saldo: Number(e.saldo),
    },
  };
}
