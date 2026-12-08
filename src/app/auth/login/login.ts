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
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  constructor(private fb: FormBuilder) {
    this.loginForm = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required]
    });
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
    if (this.loginForm.valid) {
      this.enviando.set(true);
      const { username, password } = this.loginForm.value;
      try {
        const ruta = await this.sesion.entrar(username.trim(), password);
        if (ruta) await this.router.navigateByUrl(ruta);
        else this.toast.error('Sin acceso', 'Tu rol no tiene una pantalla asignada.');
      } catch (error) {
        this.toast.error('No pudimos entrar', mensajeError(error));
      } finally {
        this.enviando.set(false);
      }
    } else {
      // Marca los campos para que aparezcan los mensajes y lleva el cursor al primero vacío
      this.loginForm.markAllAsTouched();
      const primero = this.loginForm.get('username')?.invalid ? 'username' : 'password';
      document.getElementById(primero)?.focus();
    }
  }
}