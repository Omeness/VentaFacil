import { Component, OnInit, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../core/api.service';
import { PendientesService } from '../core/pendientes.service';
import { ClpPipe } from '../core/clp.pipe';
import { Venta } from '../core/models';

type AccionAnulacion = { tipo: 'confirmar' | 'rechazar'; venta: Venta };

@Component({
  selector: 'app-revision-anulaciones',
  standalone: true,
  imports: [ClpPipe],
  template: `
    <div class="mb-4">
      <h3 class="fw-bold mb-1">Revisión de anulaciones</h3>
      <p class="text-muted small mb-2">
        Ventas que tu equipo marcó como "por anular". Rechazar la devuelve a vigente.
      </p>
      <div class="text-muted small">
        <i class="bi bi-lock me-1"></i> Sección protegida con PIN: se cierra al salir.
      </div>
    </div>

    @if (cargando()) {
      <div class="text-muted py-4">Cargando solicitudes...</div>
    } @else if (ventas().length === 0) {
      <div class="vf-card p-4 text-center text-muted">
        No hay ventas pendientes por anular.
      </div>
    } @else {
      <div class="d-flex flex-column gap-3">
        @for (v of ventas(); track v.id) {
          <div class="vf-card p-3 p-md-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
            <div>
              <div class="text-muted small mb-1">
                {{ v.vendedor_nombre }} · {{ v.fecha }} · {{ v.hora }} · {{ v.medio_pago_nombre }}
              </div>
              <div class="fw-bold fs-6 mb-1">
                {{ v.resumen_productos }} · {{ v.total | clp }}
              </div>
              <div class="text-muted small">
                Motivo: {{ v.motivo_solicitud || 'Sin motivo' }}
              </div>
            </div>
            <div class="d-flex gap-2 flex-shrink-0">
              <button
                type="button"
                class="btn btn-vf-outline px-3"
                (click)="abrir(v, 'rechazar')"
              >
                Rechazar
              </button>
              <button
                type="button"
                class="btn btn-danger px-3 fw-semibold"
                style="min-height: 44px; border-radius: 10px;"
                (click)="abrir(v, 'confirmar')"
              >
                Confirmar anulación
              </button>
            </div>
          </div>
        }
      </div>
    }

    @if (accion(); as a) {
      <div class="modal-backdrop-custom d-flex align-items-center justify-content-center p-3">
        <div class="bg-white rounded-4 p-4 shadow-lg w-100" style="max-width: 400px;" role="dialog" aria-modal="true">
          @if (a.tipo === 'confirmar') {
            <h5 class="fw-bold mb-2">¿Confirmar anulación de {{ a.venta.numero }}?</h5>
            <p class="text-muted small mb-3">
              Esta acción no se puede deshacer. La venta quedará excluida de los totales pero visible en el historial como "Anulada".
            </p>
          } @else {
            <h5 class="fw-bold mb-2">¿Rechazar anulación de {{ a.venta.numero }}?</h5>
            <p class="text-muted small mb-3">
              La venta volverá a quedar "Vigente" y seguirá contando en los totales. Si el vendedor necesita anularla, deberá solicitarlo de nuevo.
            </p>
          }
          <div class="bg-light rounded-3 p-2 small mb-4">
            <div class="fw-semibold">{{ a.venta.resumen_productos }} · {{ a.venta.total | clp }}</div>
            <div class="text-muted">{{ a.venta.vendedor_nombre }} · Motivo: {{ a.venta.motivo_solicitud || 'Sin motivo' }}</div>
          </div>
          @if (error()) {
            <div class="alert alert-danger small py-2">{{ error() }}</div>
          }
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-vf-outline flex-fill" [disabled]="procesando()" (click)="cerrar()">
              Cancelar
            </button>
            <button
              type="button"
              class="btn flex-fill fw-semibold"
              [class.btn-danger]="a.tipo === 'confirmar'"
              [class.btn-vf-primary]="a.tipo === 'rechazar'"
              [disabled]="procesando()"
              (click)="ejecutar()"
            >
              @if (procesando()) {
                Procesando...
              } @else {
                {{ a.tipo === 'confirmar' ? 'Sí, anular' : 'Sí, rechazar' }}
              }
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .modal-backdrop-custom {
      position: fixed;
      inset: 0;
      background: rgba(17, 24, 39, 0.45);
      z-index: 1050;
    }
  `,
})
export class RevisionAnulacionesComponent implements OnInit {
  ventas = signal<Venta[]>([]);
  cargando = signal(true);
  accion = signal<AccionAnulacion | null>(null);
  procesando = signal(false);
  error = signal('');

  constructor(
    private api: ApiService,
    private pendientes: PendientesService
  ) {}

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.cargando.set(true);
    this.api.getVentasPorAnular().subscribe({
      next: (list) => {
        this.ventas.set(list);
        // Mantiene sincronizado el contador del menú lateral.
        this.pendientes.porAnularCount.set(list.length);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  abrir(venta: Venta, tipo: AccionAnulacion['tipo']) {
    this.error.set('');
    this.accion.set({ tipo, venta });
  }

  cerrar() {
    if (this.procesando()) return;
    this.accion.set(null);
  }

  ejecutar() {
    const a = this.accion();
    if (!a || this.procesando()) return;
    const peticion: Observable<unknown> =
      a.tipo === 'confirmar' ? this.api.confirmarAnulacion(a.venta.id) : this.api.restituirVenta(a.venta.id);
    this.procesando.set(true);
    this.error.set('');
    peticion.subscribe({
      next: () => {
        this.procesando.set(false);
        this.accion.set(null);
        this.cargar();
      },
      error: () => {
        this.procesando.set(false);
        this.error.set('No se pudo completar la acción. Intenta nuevamente.');
      },
    });
  }
}
