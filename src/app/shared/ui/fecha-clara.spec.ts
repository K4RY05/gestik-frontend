import { fechaClara } from './fecha-clara';

describe('fechaClara', () => {
  it('convierte DD/MM/AAAA', () => expect(fechaClara('10/06/2026')).toBe('10 jun 2026'));
  it('convierte AAAA-MM-DD', () => expect(fechaClara('2026-11-03')).toBe('3 nov 2026'));
  it('sin año', () => expect(fechaClara('2026-08-31', false)).toBe('31 ago'));
  it('acepta Date', () => expect(fechaClara(new Date(2026, 0, 5))).toBe('5 ene 2026'));
  it('deja igual lo que no reconoce', () => expect(fechaClara('mañana')).toBe('mañana'));
  it('vacío', () => expect(fechaClara(null)).toBe(''));
});
