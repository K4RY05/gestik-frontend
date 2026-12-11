import type { Cliente, Direccion } from '../../../seller/cliente-direccion';

/** Orden de servicio tal como la devuelve la API (OrdenServicioDTO). */
export interface OrdenServicio {
  idOrden: number;
  folio: string;
  fechaCreacion: string;
  fechaInstalacion: string;
  horaInstalacion: string;
  observaciones: string | null;
  ivaServicioTasa: number;
  ivaMaterialTasa: number;
  subtotal: number;
  iva: number;
  total: number;
  anticipo: number;
  saldo: number;
  idCliente: number;
  nombreCliente: string;
  idDireccion: number;
  direccion: string;
  idMedioContacto: number;
  medioContacto: string;
  idEmpleado: number;
  nombreEmpleado: string;
  idEstatusPago: number;
  estatusPago: string;
  idMetodo: number;
  metodoPago: string;
  idDisponibilidad: number | null;
  disponibilidad: string | null;
  pantallas: { idPantalla: number; tamanoPantallas: string; muroFirme: number; plafonFalso: number; techo: number; desmontaje: number; total: number }[];
  materiales: { idMaterial: number; idProducto: number | null; descripcion: string; cantidad: number; precioUnitario: number; total: number }[];
  soportes: { idSoporte: number; descripcion: string; cantidad: number; precioUnitario: number; total: number }[];
  tecnicos: { idEmpleado: number; nombre: string }[];
  /** Pendiente, Completada (con comprobante) o Cancelada; lo calcula la API (spec 17 del backend). */
  estatus?: string;
}

/**
 * Datos de la hoja de servicio a partir de lo que guardó el servidor (folio, filas y totales).
 * El cliente y la dirección completos se piden aparte: la orden solo trae el nombre y la dirección en una línea.
 */
export function ordenAPdf(o: OrdenServicio, cliente?: Cliente | null, dir?: Direccion | null) {
  return {
    folio: o.folio,
    fecha: o.fechaCreacion,
    fechaInstalacion: o.fechaInstalacion,
    horaInstalacion: o.horaInstalacion,
    observaciones: o.observaciones ?? '',
    nombre: cliente?.nombre ?? o.nombreCliente,
    empresa: cliente?.empresa ?? '',
    telefono: cliente?.telefono ?? '',
    direccion: dir?.direccion ?? o.direccion,
    colonia: dir?.colonia ?? '',
    ciudad: dir?.ciudad ?? '',
    cp: dir?.cp ?? '',
    referencias: dir?.referencias ?? '',
    disponibilidad: o.disponibilidad ?? '',
    estatus: o.estatusPago,
    formaPago: o.metodoPago,
    ivaServicio: Number(o.ivaServicioTasa),
    ivaMaterial: Number(o.ivaMaterialTasa),
    datosServicio: o.pantallas,
    materiales: o.materiales,
    soportes: o.soportes,
    tecnicos: o.tecnicos.map(t => t.nombre),
    totales: {
      subtotal: Number(o.subtotal), iva: Number(o.iva), total: Number(o.total),
      anticipo: Number(o.anticipo), saldo: Number(o.saldo),
    },
  };
}
