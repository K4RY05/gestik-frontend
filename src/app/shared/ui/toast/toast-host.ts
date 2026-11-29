import { Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

/** Contenedor de avisos flotantes. Se coloca una sola vez en app.html. */
@Component({
  selector: 'app-toast-host',
  template: `
    <div class="ui-toasts" aria-live="polite" aria-atomic="false">
      @for (t of toasts.items(); track t.id) {
        <div class="ui-toast" [class.saliendo]="t.saliendo" [attr.data-tipo]="t.tipo"
             [attr.role]="t.tipo === 'error' ? 'alert' : 'status'">
          <span class="ui-ico" aria-hidden="true"></span>
          <div class="ui-toast__texto">
            <strong class="ui-toast__titulo">{{ t.titulo }}</strong>
            @if (t.detalle) { <span class="ui-toast__detalle">{{ t.detalle }}</span> }
          </div>
        </div>
      }
    </div>
  `,
})
export class ToastHost {
  protected readonly toasts = inject(ToastService);
}
