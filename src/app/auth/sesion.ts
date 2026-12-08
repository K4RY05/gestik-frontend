import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { ToastService } from '../shared/ui/toast/toast.service';

export interface UsuarioSesion {
  idUsuario: number;
  nombreUsuario: string;
  idRol: number;
  nombreRol: string;
}

/** Pantalla de inicio de cada rol, con los nombres tal como están en la BD. */
const INICIO: Record<string, string> = {
  Administrador: '/admin/main',
  Vendedor: '/seller/main',
  Técnico: '/installer/main',
};

const CLAVE = 'gestik.sesion';

interface Guardada {
  cabecera: string;
  usuario: UsuarioSesion;
}

function leer(): Guardada | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
  } catch {
    return null;
  }
}

/** Mensaje en español para un error de la API. */
export function mensajeError(error: unknown): string {
  const e = error as HttpErrorResponse;
  // Sin respuesta o sin llegar al backend: Render tarda 1 o 2 minutos en despertar
  if ([0, 502, 503, 504].includes(e.status)) {
    return 'El servidor está arrancando. Espera un minuto y vuelve a intentar.';
  }
  return e.error?.mensaje ?? 'No se pudo completar la operación.';
}

@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  // shortcut: HTTP Basic obliga a guardar la credencial; cambiar si el backend emite tokens
  private readonly actual = signal<Guardada | null>(leer());

  usuario(): UsuarioSesion | null {
    return this.actual()?.usuario ?? null;
  }

  cabecera(): string | null {
    return this.actual()?.cabecera ?? null;
  }

  inicio(): string | null {
    return INICIO[this.usuario()?.nombreRol ?? ''] ?? null;
  }

  /** Valida las credenciales. Devuelve la pantalla de inicio, o null si el rol no tiene ninguna. */
  async entrar(nombre: string, password: string): Promise<string | null> {
    // En UTF-8 para que los acentos de la contraseña lleguen bien
    const bytes = new TextEncoder().encode(`${nombre}:${password}`);
    const cabecera = `Basic ${btoa(String.fromCharCode(...bytes))}`;
    const usuario = await firstValueFrom(
      this.http.get<UsuarioSesion>('/api/v1/gestik/auth/me', { headers: { Authorization: cabecera } }),
    );
    const ruta = INICIO[usuario.nombreRol];
    if (!ruta) return null;
    const sesion = { cabecera, usuario };
    sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    this.actual.set(sesion);
    return ruta;
  }

  cerrar(): void {
    sessionStorage.removeItem(CLAVE);
    this.actual.set(null);
    this.router.navigateByUrl('/login');
  }
}

/** Agrega la credencial a las peticiones a la API y atiende sus errores. */
export const interceptorSesion: HttpInterceptorFn = (peticion, siguiente) => {
  const sesion = inject(Sesion);
  const toast = inject(ToastService);
  const cabecera = sesion.cabecera();
  // Solo rutas propias: la credencial nunca sale a otro dominio. El login trae la suya y atiende sus errores.
  if (!cabecera || !peticion.url.startsWith('/api/') || peticion.headers.has('Authorization')) {
    return siguiente(peticion);
  }
  return siguiente(peticion.clone({ setHeaders: { Authorization: cabecera } })).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        sesion.cerrar();
        toast.error('Tu sesión terminó', 'Vuelve a entrar con tu usuario y contraseña.');
      } else {
        toast.error('No se pudo completar', mensajeError(error));
      }
      return throwError(() => error);
    }),
  );
};

/** Exige sesión y un rol de `data.roles`. La autorización real la aplica el backend. */
export const guardSesion: CanActivateFn = ruta => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  const usuario = sesion.usuario();
  if (!usuario) return router.parseUrl('/login');
  const roles: string[] = ruta.data['roles'];
  return roles.includes(usuario.nombreRol) || router.parseUrl(sesion.inicio() ?? '/login');
};
