/**
 * Catálogo de códigos postales para sugerir colonia y ciudad al capturar el C.P.
 *
 * IMPORTANTE: está vacío a propósito. Hay que llenarlo con datos reales de SEPOMEX
 * (catálogo gratuito de Correos de México, "Consulta de códigos postales", descarga en TXT/Excel)
 * o, mejor, reemplazar `buscarCP` por una llamada al backend que consulte ese catálogo.
 *
 * Formato de cada entrada:
 *   '56100': { ciudad: 'Texcoco', colonias: ['Centro', '...'] },
 */
export interface DatosCP {
  ciudad: string;
  colonias: string[];
}

const CATALOGO: Record<string, DatosCP> = {};

/** Colonias y ciudad de un código postal, o null si no está en el catálogo. */
export function buscarCP(cp: string | null | undefined): DatosCP | null {
  return /^\d{5}$/.test(String(cp ?? '')) ? CATALOGO[String(cp)] ?? null : null;
}
