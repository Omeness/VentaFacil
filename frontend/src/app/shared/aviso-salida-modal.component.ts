import { Component, EventEmitter, Output } from '@angular/core';
import { ClpPipe } from '../core/clp.pipe';
import { VentasPendientesService } from '../core/ventas-pendientes.service';

/** Aviso al cerrar sesión con ventas guardadas sin conexión que aún no llegan al servidor. */
@Component({
  selector: 'app-aviso-salida-modal',
  standalone: true,
  imports: [ClpPipe],
  template: `
    <div class="modal-backdrop-custom d-flex align-items-center justify-content-center p-3">
      <div class="bg-white rounded-4 p-4 shadow-lg w-100" style="max-width: 400px;" role="dialog" aria-modal="true">
        <h5 class="fw-bold mb-2">Tienes ventas sin enviar</h5>
        <p class="text-muted small mb-3">
          {{ cola.cantidad() }} {{ cola.cantidad() === 1 ? 'venta guardada' : 'ventas guardadas' }} sin conexión
          ({{ cola.total() | clp }}) todavía no {{ cola.cantidad() === 1 ? 'llega' : 'llegan' }} al servidor.
        </p>
        <p class="text-muted small mb-4">
          Si sales, quedarán guardadas en este dispositivo y se enviarán cuando vuelvas a ingresar con tu usuario.
        </p>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-vf-primary flex-fill" (click)="cancelar.emit()">
            Quedarme
          </button>
          <button type="button" class="btn btn-vf-outline flex-fill" (click)="confirmar.emit()">
            Salir igual
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .modal-backdrop-custom {
      position: fixed;
      inset: 0;
      background: rgba(17, 24, 39, 0.45);
      z-index: 1070;
    }
  `,
})
export class AvisoSalidaModalComponent {
  @Output() confirmar = new EventEmitter<void>();
  @Output() cancelar = new EventEmitter<void>();

  constructor(public cola: VentasPendientesService) {}
}
