import { Component, Input, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Sesion } from '../../auth/sesion';
@Component({
  imports: [CommonModule],
  selector: 'app-navbar',
  styleUrl: './navbar.css',
  templateUrl: './navbar.html',
})
export class Navbar {
 @Input() sucursal: string = 'Sucursal';
  private readonly sesion = inject(Sesion);

  get usuario(): string {
    return this.sesion.usuario()?.nombreUsuario ?? 'Usuario';
  }

  isDropdownOpen: boolean = false;

  toggleDropdown(event: Event) {
    event.stopPropagation();
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  logout() {
    this.isDropdownOpen = false;
    this.sesion.cerrar();
  }

  // Cierra el menú desplegable si se hace clic fuera del componente
  @HostListener('document:click')
  onDocumentClick() {
    this.isDropdownOpen = false;
  }
}

