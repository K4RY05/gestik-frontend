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

const INICIO: Record<string, string> = {
  Administrador: '/admin/main',
  Vendedor: '/seller/main',
  Técnico: '/installer/main',
};

const CLAVE = 'gestik.sesion';

interface Guardada {
  cabecera: string;
  usuario: UsuarioSesion;
  sucursal?: string | null;
}

function leer(): Guardada | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
  } catch {
    return null;
  }
}

// Textos de la API escritos para programadores, traducidos para quien usa la app.
const MENSAJES_CLAROS: Record<string, string> = {
  'La operación viola una restricción de la base de datos':
    'Ya existe un registro con esos datos, quizá uno que se eliminó antes. Usa un nombre diferente.',
  'Credenciales ausentes o inválidas': 'El usuario o la contraseña no son correctos.',
  'El archivo excede el tamaño máximo permitido': 'El archivo pesa más de 5 MB. Elige uno más ligero.',
  'El cuerpo de la petición no es un JSON válido o tiene un tipo incorrecto':
    'Algún dato no tiene el formato correcto. Revísalo e intenta de nuevo.',
};

export function mensajeError(error: unknown): string {
  const e = error as HttpErrorResponse;
  if ([0, 502, 503, 504].includes(e.status)) {
    return 'El servidor está arrancando. Espera un minuto y vuelve a intentar.';
  }
  if (e.status >= 500) {
    return 'Algo falló de nuestro lado. Intenta de nuevo en un momento.';
  }
  const mensaje: string | undefined = e.error?.mensaje;
  if (mensaje === 'Datos inválidos') return 'Revisa los datos capturados e intenta de nuevo.';
  return MENSAJES_CLAROS[mensaje ?? ''] ?? mensaje ?? 'No se pudo completar la operación.';
}

@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly actual = signal<Guardada | null>(leer());

  usuario(): UsuarioSesion | null {
    return this.actual()?.usuario ?? null;
  }

  sucursal(): string | null {
    return this.actual()?.sucursal ?? null;
  }

  cabecera(): string | null {
    return this.actual()?.cabecera ?? null;
  }

  inicio(): string | null {
    return INICIO[this.usuario()?.nombreRol ?? ''] ?? null;
  }

  async entrar(nombre: string, password: string): Promise<string | null> {
    const bytes = new TextEncoder().encode(`${nombre}:${password}`);
    const cabecera = `Basic ${btoa(String.fromCharCode(...bytes))}`;
    const usuario = await firstValueFrom(
      this.http.get<UsuarioSesion>('/api/v1/gestik/auth/me', { headers: { Authorization: cabecera } }),
    );
    const ruta = INICIO[usuario.nombreRol];
    if (!ruta) return null;
    // /auth/me no trae la sucursal: se toma del empleado ligado al usuario. Si falla, se entra sin ella.
    const empleados = await firstValueFrom(
      this.http.get<{ idUsuario: number | null; nombreSucursal: string | null }[]>('/api/v1/gestik/empleados', {
        headers: { Authorization: cabecera },
      }),
    ).catch(() => []);
    const sucursal = empleados.find(e => e.idUsuario === usuario.idUsuario)?.nombreSucursal ?? null;
    const sesion = { cabecera, usuario, sucursal };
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

export const interceptorSesion: HttpInterceptorFn = (peticion, siguiente) => {
  const sesion = inject(Sesion);
  const toast = inject(ToastService);
  const cabecera = sesion.cabecera();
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

export const guardSesion: CanActivateFn = ruta => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  const usuario = sesion.usuario();
  if (!usuario) return router.parseUrl('/login');
  const roles: string[] = ruta.data['roles'];
  return roles.includes(usuario.nombreRol) || router.parseUrl(sesion.inicio() ?? '/login');
};
