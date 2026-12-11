import { aFolios, ciudadDe } from './folios';

const sucursales = [{ idSucursal: 1, nombre: 'Sucursal Texcoco', prefijoFolio: 'TX' }];

export const ordenApi = (id: number, extra: object = {}) => ({
  idOrden: id, folio: `TX-00${id}`, fechaCreacion: '2026-12-01', fechaInstalacion: '2026-12-05', horaInstalacion: '10:00',
  observaciones: null, ivaServicioTasa: 0.16, ivaMaterialTasa: 0.16, subtotal: 1000, iva: 160, total: 1160,
  anticipo: 0, saldo: 1160, idCliente: 5, nombreCliente: 'Carlos', idDireccion: 8,
  direccion: 'Av. Hidalgo 120, Col. Centro, Texcoco, C.P. 56100', idMedioContacto: 1, medioContacto: 'WhatsApp',
  idEmpleado: 2, nombreEmpleado: 'Ana Martínez', idEstatusPago: 3, estatusPago: 'Sin pagar', idMetodo: 1,
  metodoPago: 'Efectivo', idDisponibilidad: null, disponibilidad: null, pantallas: [], soportes: [],
  materiales: [{ idMaterial: 1, idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150, total: 300 }],
  tecnicos: [{ idEmpleado: 3, nombre: 'Luis Ramírez' }], estatus: 'Pendiente', ...extra,
});

export const entregaApi = (id: number, extra: object = {}) => ({
  idEntrega: id, folio: `PL-00${id}`, fecha: '2026-12-02', tipoEntrega: 'Sucursal', fechaEntrega: '2026-12-06',
  observaciones: null, subtotal: 500, descuento: 0, costoEnvio: 0, tasaIva: 0.16, iva: 80, total: 580,
  anticipo: 580, saldo: 0, idCliente: 6, nombreCliente: 'Lucía', idVendedor: 4, nombreVendedor: 'María López',
  idMedioContacto: 2, medioContacto: 'Facebook', idSucursalSalida: 2, sucursalSalida: 'Sucursal Plutarco',
  idSucursalEntrega: 2, sucursalEntrega: 'Sucursal Plutarco', idDireccion: null, direccion: null,
  idMetodo: 2, metodoPago: 'Transferencia', idEstatusPago: 1, estatusPago: 'Pagado',
  detalle: [{ idProducto: null, descripcion: 'Soporte fijo', cantidad: 1, precioUnitario: 500 }], estatus: 'Completada', ...extra,
});

describe('aFolios', () => {
  it('une órdenes y entregas con sucursal por prefijo, ciudad, líneas y estatus de la API', () => {
    const [o, e] = aFolios([ordenApi(1)], [entregaApi(2)], sucursales);
    expect(o).toMatchObject({ tipo: 'servicio', folio: 'TX-001', sucursal: 'Sucursal Texcoco', ciudad: 'Texcoco',
      vendedor: 'Ana Martínez', tecnicos: ['Luis Ramírez'], estatus: 'Pendiente', fechaTrabajo: '2026-12-05' });
    expect(o.lineas).toEqual([{ idProducto: 7, descripcion: 'Cable HDMI', cantidad: 2, precioUnitario: 150 }]);
    expect(e).toMatchObject({ tipo: 'entrega', sucursal: 'Sin sucursal', ciudad: null, estatus: 'Completada', saldo: 0 });
  });

  it('toma la ciudad del texto de la dirección', () => {
    expect(ciudadDe('Calle 8, Col. San Juan, Ciudad de México, C.P. 01000')).toBe('Ciudad de México');
    expect(ciudadDe('texto libre')).toBeNull();
  });
});
