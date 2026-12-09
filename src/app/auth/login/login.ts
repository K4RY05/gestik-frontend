import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { Sesion, mensajeError } from '../sesion';

@Component({
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  loginForm: FormGroup;
  hidePassword = true;
  /** true mientras se envían los datos: el botón muestra "Entrando…". */
  readonly enviando = signal(false);
  /** Mensaje cuando el usuario o la contraseña no son correctos. */
  readonly errorAcceso = signal('');
  /** true si el teclado tiene activadas las mayúsculas mientras escribe la contraseña. */
  readonly mayusculas = signal(false);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  constructor(private fb: FormBuilder) {
    this.loginForm = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required]
    });
  }

  revisarMayusculas(ev: KeyboardEvent): void {
    if (typeof ev.getModifierState === 'function') this.mayusculas.set(ev.getModifierState('CapsLock'));
  }

  togglePasswordVisibility() {
    this.hidePassword = !this.hidePassword;
  }

  /** Muestra el mensaje de un campo solo después de que el usuario lo tocó o intentó entrar. */
  invalido(campo: 'username' | 'password'): boolean {
    const c = this.loginForm.get(campo);
    return !!c && c.invalid && c.touched;
  }

  async onSubmit() {
    if (this.enviando()) return;
    this.errorAcceso.set('');
    if (this.loginForm.valid) {
      this.enviando.set(true);
      console.log('Formulario enviado:', this.loginForm.value);
      // Aquí iría la llamada a tu servicio de autenticación
      await esperarRespuesta();
      this.enviando.set(false);
    } else {
      // Marca los campos para que aparezcan los mensajes y lleva el cursor al primero vacío
      this.loginForm.markAllAsTouched();
      const primero = this.loginForm.get('username')?.invalid ? 'username' : 'password';
      document.getElementById(primero)?.focus();
    }
  }

  /** Mensaje claro cuando el usuario o la contraseña no coinciden. Borra la contraseña y lleva el cursor ahí. */
  avisarDatosIncorrectos(): void {
    this.errorAcceso.set('El usuario o la contraseña no son correctos. Revisa que estén bien escritos y que no tengas activadas las mayúsculas.');
    this.loginForm.get('password')?.reset('');
    document.getElementById('password')?.focus();
  }
}