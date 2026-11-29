import { Pipe, PipeTransform } from '@angular/core';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Fecha sin ambigüedad: "10 jun 2026" en lugar de "10/06/2026"
 * (así nadie confunde el día con el mes).
 * Acepta "DD/MM/AAAA", "AAAA-MM-DD" o un Date. Si no la reconoce, la deja igual.
 * Solo cambia cómo se muestra: los datos y los PDF no se tocan.
 */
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

@Pipe({ name: 'fechaClara' })
export class FechaClaraPipe implements PipeTransform {
  transform(valor: string | Date | null | undefined, conAnio = true): string {
    return fechaClara(valor, conAnio);
  }
}
