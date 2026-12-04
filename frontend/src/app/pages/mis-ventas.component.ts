import { Component, OnInit, effect, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ClpPipe } from '../core/clp.pipe';
import { Venta } from '../core/models';
import { PendientesService } from '../core/pendientes.service';
import { VentasPendientesService } from '../core/ventas-pendientes.service';

@Component({
  selector: 'app-mis-ventas',
  standalone: true,
  imports: [FormsModule, ClpPipe],
  template: `
    <div class="mx-auto p-3" style="max-width: 560px;">
      <h5 class="fw-bold mb-3">Mis ventas de hoy</h5>

      <div class="rounded-4 p-3 mb-2 d-flex justify-content-between align-items-center" style="background-color: var(--vf-primary-light);">
        <div>
          <div class="small fw-medium text-vf-primary">Total de tu turno</div>
          <div class="fw-bold fs-2 text-vf-primary">{{ totalTurno() | clp }}</div>
        </div>
        <div class="text-end small text-vf-primary">
          <div>{{ cantidadVentas() }} {{ cantidadVentas() === 1 ? 'venta' : 'ventas' }}</div>
          @if (porAnularCount() > 0) {
            <div>{{ porAnularCount() }} por anular</div>
          }
        </div>
      </div>

      <p class="text-muted small mb-3">
        Las ventas por anular siguen sumando hasta que el administrador las revise.
      </p>

      @if (colaOffline.cantidad() > 0) {
        <!-- Ventas guardadas sin conexión: no suman al turno hasta que llegan al servidor -->
        <div class="rounded-4 p-3 mb-3 border border-warning-subtle" style="background-color: #FFFBEB;">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div>
              <div class="small fw-semibold" style="color: #B45309;">
                <i class="bi bi-cloud-arrow-up me-1"></i>Pendientes de envío
              </div>
              <div class="small text-muted">
                {{ colaOffline.cantidad() }} {{ colaOffline.cantidad() === 1 ? 'venta' : 'ventas' }} ·
                {{ colaOffline.total() | clp }} · aún no suman a tu turno
              </div>
            </div>
            <button
              type="button"
              class="btn btn-sm btn-vf-outline"
              [disabled]="colaOffline.sincronizando()"
              (click)="colaOffline.sincronizar(true)"
            >
              {{ colaOffline.sincronizando() ? 'Enviando...' : 'Reintentar envío' }}
            </button>
          </div>

          <div class="d-flex flex-column gap-2">
            @for (p of colaOffline.ventas(); track p.id_cliente) {
              <div class="bg-white rounded-3 p-2 px-3 small">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="text-muted">{{ horaLocal(p.creada_en) }} · {{ p.medio_pago_nombre }}</span>
                  @if (p.estado === 'rechazada') {
                    <span class="badge text-bg-danger">Requiere revisión</span>
                  } @else if (p.estado === 'enviando') {
                    <span class="badge text-bg-secondary">Enviando...</span>
                  } @else {
                    <span class="badge text-bg-warning">Pendiente de envío</span>
                  }
                </div>
                <div class="d-flex justify-content-between gap-2">
                  <span class="fw-medium">{{ resumenItems(p.items) }}</span>
                  <span class="fw-bold">{{ p.total | clp }}</span>
                </div>
                @if (p.error) {
                  <div class="text-danger mt-1">{{ p.error }}</div>
                }
              </div>
            }
          </div>
        </div>
      }

      @if (cargando()) {
        <div class="text-center text-muted py-4">Cargando ventas...</div>
      } @else if (ventas().length === 0) {
        <div class="vf-card p-4 text-center text-muted">
          Aún no hay registros para el día de hoy.
        </div>
      } @else {
        <div class="d-flex flex-column gap-2">
          @for (v of ventas(); track v.id) {
            <div class="vf-card p-3">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="text-muted small">
                  {{ v.numero }} · {{ v.hora }} · {{ v.medio_pago_nombre }}
                </span>
                @if (v.estado === 'vigente') {
                  <span class="badge-vigente">Vigente</span>
                } @else if (v.estado === 'por_anular') {
                  <span class="badge-por-anular">Por anular</span>
                } @else {
                  <span class="badge-anulada">Anulada</span>
                }
              </div>

              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <span
                  class="fw-medium"
                  [class.text-decoration-line-through]="v.estado === 'anulada'"
                  [class.text-muted]="v.estado === 'anulada'"
                >
                  {{ v.resumen_productos }}
                </span>
                <span
                  class="fw-bold"
                  [class.text-decoration-line-through]="v.estado === 'anulada'"
                  [class.text-muted]="v.estado === 'anulada'"
                >
                  {{ v.total | clp }}
                </span>
              </div>

              @if (v.estado === 'vigente') {
                <button
                  type="button"
                  class="btn btn-link text-vf-primary text-decoration-none p-0 small fw-medium mt-1"
                  (click)="abrirModalAnulacion(v)"
                >
                  Solicitar anulación
                </button>
              }
            </div>
          }
        </div>
      }
    </div>

    @if (ventaASolicitar()) {
      <!-- Pantalla 6: Solicitar anulación -->
      <div class="modal-backdrop-custom d-flex align-items-end align-items-sm-center justify-content-center p-sm-3">
        <div class="bg-white rounded-top-4 rounded-sm-4 p-4 w-100 shadow-lg" style="max-width: 440px;">
          <h5 class="fw-bold mb-3">¿Solicitar anulación de la venta {{ ventaASolicitar()!.numero }}?</h5>

          <div class="vf-card p-3 mb-3 small">
            <div class="d-flex justify-content-between text-muted mb-1">
              <span>{{ ventaASolicitar()!.hora }} · {{ ventaASolicitar()!.medio_pago_nombre }}</span>
              <span class="fw-bold text-dark">{{ ventaASolicitar()!.total | clp }}</span>
            </div>
            <div>{{ ventaASolicitar()!.resumen_productos }}</div>
          </div>

          <div class="mb-3">
            <label class="form-label small fw-medium">Motivo (opcional)</label>
            <textarea
              class="form-control rounded-3"
              rows="2"
              placeholder="Ej: Me equivoqué de medio de pago"
              [(ngModel)]="motivo"
            ></textarea>
          </div>

          <p class="text-muted small mb-3">
            El administrador la revisará. Mientras tanto, la venta sigue sumando en tu turno.
          </p>

          <div class="d-flex gap-2">
            <button
              type="button"
              class="btn btn-vf-outline flex-fill"
              (click)="ventaASolicitar.set(null)"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-vf-primary flex-fill"
              [disabled]="enviando()"
              (click)="confirmarSolicitud()"
            >
              {{ enviando() ? 'Enviando...' : 'Solicitar' }}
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
export class MisVentasComponent implements OnInit {
  totalTurno = signal(0);
  cantidadVentas = signal(0);
  porAnularCount = signal(0);
  ventas = signal<Venta[]>([]);
  cargando = signal(true);

  ventaASolicitar = signal<Venta | null>(null);
  motivo = '';
  enviando = signal(false);

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private pendientes: PendientesService,
    public colaOffline: VentasPendientesService
  ) {
    // Cuando una venta pendiente llega al servidor, se recarga la lista para que aparezca y sume.
    let primera = true;
    effect(() => {
      this.colaOffline.enviadas();
      if (primera) {
        primera = false;
        return;
      }
      untracked(() => this.cargar());
    });
  }

  horaLocal(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  }

  resumenItems(items: { nombre: string; cantidad: number }[]): string {
    return items.map((i) => `${i.cantidad}× ${i.nombre}`).join(', ');
  }

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.cargando.set(true);
    this.api.getMisVentas().subscribe({
      next: (res) => {
        this.totalTurno.set(res.total_turno);
        this.cantidadVentas.set(res.cantidad_ventas);
        this.porAnularCount.set(res.por_anular_count);
        this.ventas.set(res.ventas);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  abrirModalAnulacion(v: Venta) {
    this.motivo = '';
    this.ventaASolicitar.set(v);
  }

  confirmarSolicitud() {
    const v = this.ventaASolicitar();
    if (!v) return;
    this.enviando.set(true);
    this.api.solicitarAnulacion(v.id, this.motivo.trim()).subscribe({
      next: () => {
        this.enviando.set(false);
        this.ventaASolicitar.set(null);
        this.cargar();
        // Si quien solicita es la administradora, su contador de Gestión se actualiza al instante.
        if (this.auth.esAdmin()) this.pendientes.refrescar();
      },
      error: () => this.enviando.set(false),
    });
  }
}
