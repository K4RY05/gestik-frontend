import { AbstractControl } from '@angular/forms';

/**
 * Mensajes de validación en lenguaje cotidiano.
 * Dicen qué hacer (no qué está "mal") y dan un ejemplo cuando ayuda.
 */
const PIDE: Record<string, string> = {
  // Cliente
  nombre: 'Escribe el nombre del cliente.',
  telefono: 'Escribe el teléfono del cliente.',
  direccion: 'Escribe la calle y el número.',
  colonia: 'Escribe la colonia.',
  ciudad: 'Escribe la ciudad o alcaldía.',
  cp: 'Escribe el código postal.',
  // Servicio
  empleadoResponsable: 'Elige quién atendió al cliente.',
  fechaInstalacion: 'Elige el día de la instalación.',
  horaInstalacion: 'Elige la hora de la instalación.',
  // Entrega
  fecha: 'Falta la fecha del registro.',
  vendedor: 'Elige quién hizo la venta.',
  fechaEntrega: 'Elige el día de la entrega.',
  disponibilidad: 'Elige si ya pagó, si pagó una parte o si no ha pagado.',
};

const FORMATO: Record<string, string> = {
  telefono: 'El teléfono lleva 10 números, sin espacios. Ejemplo: 5512345678',
  cp: 'El código postal lleva 5 números. Ejemplo: 56100',
};

export function mensajeAmable(key: string, c: AbstractControl | null | undefined): string {
  if (c?.hasError('required')) return PIDE[key] ?? 'Este dato hace falta para poder guardar.';
  if (c?.hasError('minlength')) return 'Parece muy corto. Escribe al menos 3 letras.';
  if (c?.hasError('min')) return 'La cantidad no puede ser menor a cero.';
  if (c?.hasError('pattern')) return FORMATO[key] ?? 'Revisa este dato, parece que le falta algo.';
  return 'Revisa este dato, parece que le falta algo.';
}
