import { Pipe, PipeTransform } from '@angular/core';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];


export function fechaClara(valor: string | Date | null | undefined, conAnio = true): string {
  if (valor === null || valor === undefined || valor === '') return '';
  let d: number, m: number, a: number;

  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    d = valor.getDate(); m = valor.getMonth() + 1; a = valor.getFullYear();
  } else {
    const s = String(valor).trim();
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (dmy) { d = +dmy[1]; m = +dmy[2]; a = +dmy[3]; }
    else if (iso) { a = +iso[1]; m = +iso[2]; d = +iso[3]; }
    else return s;
  }
  if (m < 1 || m > 12) return String(valor);
  return conAnio ? `${d} ${MESES[m - 1]} ${a}` : `${d} ${MESES[m - 1]}`;
}

/** Convierte "2026-12-02" en una fecha local (sin el desfase de zona horaria de new Date("2026-12-02")). */
export function fechaDesdeISO(iso: string | null | undefined): Date | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!r) return null;
  const d = new Date(+r[1], +r[2] - 1, +r[3]);
  return isNaN(d.getTime()) ? null : d;
}

/** "2026-12-02" → "2 de diciembre de 2026". Vacío si la fecha no es válida. */
export function fechaLarga(iso: string | null | undefined): string {
  const d = fechaDesdeISO(iso);
  if (!d) return '';
  return `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]} de ${d.getFullYear()}`;
}

/**
 * Aviso (no bloquea) cuando una fecha programada es poco común:
 * domingo o más de 30 días adelante. Vacío si la fecha es normal.
 */
export function avisoFecha(iso: string | null | undefined): string {
  const d = fechaDesdeISO(iso);
  if (!d) return '';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const dias = Math.round((d.getTime() - hoy.getTime()) / 86_400_000);
  if (d.getDay() === 0) return `Revisa la fecha: No laboramos el ${fechaLarga(iso)}.`;
  if (dias > 30) return `Revisa la fecha: es dentro de ${dias} días. ¿Es correcta?`;
  return '';
}

@Pipe({ name: 'fechaClara' })
export class FechaClaraPipe implements PipeTransform {
  transform(valor: string | Date | null | undefined, conAnio = true): string {
    return fechaClara(valor, conAnio);
  }
}
