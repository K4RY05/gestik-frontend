export type StatusTone = 'pendiente' | 'proceso' | 'completado' | 'cancelado' | 'activo' | 'inactivo' | 'neutral';

const quitarAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Traduce el texto del estado (tal como viene de los datos) a un tono visual. */
export function statusTone(estado: string | boolean | null | undefined): StatusTone {
  if (estado === true) return 'activo';
  if (estado === false) return 'inactivo';

  const s = quitarAcentos(String(estado ?? '')).trim().toLowerCase();
  if (!s) return 'neutral';

  if (s.includes('cancel')) return 'cancelado';
  if (s === 'inactivo' || s.includes('suspend')) return 'inactivo';
  if (s === 'activo') return 'activo';
  if (s === 'hoy') return 'proceso';
  if (s === 'proxima') return 'pendiente';
  if (s === 'pasada') return 'neutral';
  if (s.startsWith('sin ') || s.startsWith('no ') || s.includes('pendiente') || s.includes('por asignar')) return 'pendiente';
  if (s.includes('proceso') || s.includes('falta') || s.includes('asignado') || s.includes('camino') || s.includes('programad')) return 'proceso';
  if (s.includes('entregad') || s.includes('complet') || s.includes('pagado') || s.includes('instalad') || s.includes('cerrad') || s.includes('con ticket') || s.includes('con comprobante')) return 'completado';
  return 'neutral';
}
