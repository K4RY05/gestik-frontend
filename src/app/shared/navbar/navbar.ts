import { Component, Input, Output, EventEmitter, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

@Component({
  imports: [CommonModule],
  selector: 'app-navbar',
  styleUrl: './navbar.css',
  templateUrl: './navbar.html',
})
export class Navbar {
  @Input() sucursal: string = 'Sucursal';
  @Input() usuario: string = 'Usuario';
  @Output() onLogout = new EventEmitter<void>();

  private readonly router = inject(Router);

  isDropdownOpen: boolean = false;

  /** Panel principal del rol actual (/seller/main, /installer/main o /admin/main). */
  get rutaInicio(): string {
    const seccion = this.router.url.split('/')[1] || '';
    return ['seller', 'installer', 'admin'].includes(seccion) ? `/${seccion}/main` : '/login';
  }

  /** En el panel principal no se muestra "Inicio" porque ya está ahí. */
  get enInicio(): boolean {
    return this.router.url.split('?')[0] === this.rutaInicio;
  }

  irAInicio(): void {
    this.router.navigateByUrl(this.rutaInicio);
  }

  toggleDropdown(event: Event) {
    event.stopPropagation();
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  /** Si hay una captura sin guardar, la pantalla pregunta antes de salir. */
  logout() {
    this.isDropdownOpen = false;
    this.onLogout.emit();
    this.router.navigate(['/login']);
  }

  // Cierra el menú desplegable si se hace clic fuera del componente
  @HostListener('document:click')
  onDocumentClick() {
    this.isDropdownOpen = false;
  }

  // Esc cierra el menú y regresa el foco al botón del usuario
  @HostListener('document:keydown.escape')
  onEscape() {
    if (!this.isDropdownOpen) return;
    this.isDropdownOpen = false;
    document.querySelector<HTMLElement>('.user-trigger')?.focus();
  }
}
