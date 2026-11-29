/**
 * Pausa corta para que el usuario vea el estado "Guardando…" en el botón.
 *
 * Hoy los guardados solo hacen console.log (todavía no hay API). Cuando se conecte
 * el backend, sustituye `await esperarRespuesta()` por la llamada real
 * (por ejemplo `await firstValueFrom(this.api.guardar(datos))`) y el botón
 * mostrará la espera real del servidor sin cambiar nada más.
 */
export function esperarRespuesta(ms = 650): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
