export function esperarRespuesta(ms = 650): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
