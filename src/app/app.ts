import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastHost } from './shared/ui/toast/toast-host';
import { ConfirmarHost } from './shared/ui/confirmar/confirmar-host';

@Component({
  imports: [RouterOutlet, ToastHost, ConfirmarHost],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('gestik-frontend');
}
