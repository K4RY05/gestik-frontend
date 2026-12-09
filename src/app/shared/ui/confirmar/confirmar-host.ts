import { Component, inject } from '@angular/core';
import { ConfirmarService } from './confirmar.service';
import { Dialogo } from '../dialogo';

/** Contenedor de la ventana de confirmación. Se coloca una sola vez en app.html. */
@Component({
  selector: 'app-confirmar-host',
  imports: [Dialogo],
  template: `
    @if (svc.actual(); as p) {
      <div class="modal-backdrop">
        <div class="modal-card modal-confirmar" role="alertdialog" aria-modal="true"
             aria-labelledby="confirmar-titulo" [attr.aria-describedby]="p.detalle ? 'confirmar-detalle' : null"
             appDialogo (cerrar)="p.responder(false)">
          <h2 class="modal-title" id="confirmar-titulo">{{ p.titulo }}</h2>
          @if (p.detalle) { <p class="modal-confirmar__detalle" id="confirmar-detalle">{{ p.detalle }}</p> }
          <div class="modal-actions">
            <button type="button" class="btn-cancel" (click)="p.responder(false)">{{ p.no }}</button>
            <button type="button" [class]="p.peligro ? 'btn-delete-confirm' : 'btn-save'" (click)="p.responder(true)">{{ p.si }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmarHost {
  protected readonly svc = inject(ConfirmarService);
}
