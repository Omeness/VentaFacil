import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, computed, signal } from '@angular/core';
import { AuthService, EstadoPin } from '../core/auth.service';

@Component({
  selector: 'app-pin-modal',
  standalone: true,
  template: `
    <div class="pin-backdrop d-flex align-items-center justify-content-center p-3">
      <div class="pin-card bg-white rounded-4 shadow-lg p-4 w-100" style="max-width: 360px;">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div class="pin-icon-circle d-flex align-items-center justify-content-center">
            <i class="bi bi-lock text-vf-primary fs-5"></i>
          </div>
          <button
            type="button"
            class="btn btn-link text-vf-primary text-decoration-none fw-semibold p-0"
            (click)="cancelar.emit()"
          >
            Cancelar
          </button>
        </div>

        <h5 class="fw-bold mb-2">Ingresa tu PIN</h5>
        <p class="text-muted small mb-4">
          {{ seccionNombre }} es una sección protegida. Ingresa tu PIN de 4 dígitos; la sección se cierra cuando sales de ella.
        </p>

        <div class="d-flex justify-content-center gap-3 mb-3">
          @for (i of [0, 1, 2, 3]; track i) {
            <span class="pin-dot" [class.filled]="pin().length > i"></span>
          }
        </div>

        @if (bloqueado()) {
          <div class="alert alert-danger py-2 px-3 small text-center mb-3" role="alert">
            <div class="fw-semibold">PIN bloqueado por intentos fallidos</div>
            <div>Podrás intentarlo de nuevo en <span class="fw-bold">{{ tiempoRestante() }}</span></div>
          </div>
          <div class="alert alert-light border py-2 px-3 small text-center mb-3">
            <i class="bi bi-question-circle me-1"></i>
            ¿Olvidaste tu PIN? Contacta a soporte para restablecerlo.
          </div>
        } @else {
          @if (errorMsg()) {
            <div class="alert alert-danger py-2 px-3 small text-center mb-2" role="alert">
              {{ errorMsg() }}
            </div>
          }
          @if (intentosRestantes() !== null && intentosRestantes()! < maxIntentos()) {
            <p class="small text-center mb-3" [class.text-danger]="intentosRestantes() === 1" [class.text-muted]="intentosRestantes() !== 1">
              {{ intentosRestantes() === 1 ? 'Te queda 1 intento' : 'Te quedan ' + intentosRestantes() + ' intentos' }}
              antes de que el PIN se bloquee.
            </p>
          }
        }

        <div class="row g-2 mb-3">
          @for (num of ['1', '2', '3', '4', '5', '6', '7', '8', '9']; track num) {
            <div class="col-4">
              <button
                type="button"
                class="btn btn-vf-outline w-100 py-2 fs-5 fw-semibold"
                [disabled]="bloqueado()"
                (click)="agregarDigito(num)"
              >
                {{ num }}
              </button>
            </div>
          }
          <div class="col-4">
            <button
              type="button"
              class="btn btn-vf-outline w-100 py-2 fw-medium"
              [disabled]="bloqueado()"
              (click)="borrar()"
            >
              Borrar
            </button>
          </div>
          <div class="col-4">
            <button
              type="button"
              class="btn btn-vf-outline w-100 py-2 fs-5 fw-semibold"
              [disabled]="bloqueado()"
              (click)="agregarDigito('0')"
            >
              0
            </button>
          </div>
          <div class="col-4">
            <button
              type="button"
              class="btn btn-vf-primary w-100 py-2 fw-semibold"
              [disabled]="pin().length !== 4 || cargando() || bloqueado()"
              (click)="enviar()"
            >
              Entrar
            </button>
          </div>
        </div>

        <p class="text-muted text-center mb-0" style="font-size: 0.78rem;">
          Tras {{ maxIntentos() }} intentos fallidos, el PIN se bloquea por 1:30 minutos.
        </p>
      </div>
    </div>
  `,
  styles: `
    .pin-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(17, 24, 39, 0.45);
      z-index: 1060;
    }
    .pin-icon-circle {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background-color: var(--vf-primary-soft);
    }
    .pin-dot {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 1.5px solid #9CA3AF;
      background-color: transparent;
      display: inline-block;
    }
    .pin-dot.filled {
      background-color: #111827;
      border-color: #111827;
    }
  `,
})
export class PinModalComponent implements OnInit, OnDestroy {
  @Input() seccionNombre = 'Esta sección';
  @Output() verificado = new EventEmitter<void>();
  @Output() cancelar = new EventEmitter<void>();

  pin = signal('');
  errorMsg = signal('');
  cargando = signal(false);

  intentosRestantes = signal<number | null>(null);
  maxIntentos = signal(5);
  segundosBloqueo = signal(0);
  bloqueado = computed(() => this.segundosBloqueo() > 0);
  tiempoRestante = computed(() => {
    const s = this.segundosBloqueo();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor(private auth: AuthService) {}

  ngOnInit() {
    // Si el PIN ya estaba bloqueado (p. ej. se cerró y reabrió el modal), se muestra de inmediato.
    this.auth.estadoPin().subscribe({
      next: (estado) => this.aplicarEstado(estado),
      error: () => {},
    });
  }

  ngOnDestroy() {
    this.detenerTemporizador();
  }

  agregarDigito(d: string) {
    if (this.bloqueado()) return;
    if (this.pin().length < 4) {
      this.errorMsg.set('');
      this.pin.update((p) => p + d);
    }
  }

  borrar() {
    this.errorMsg.set('');
    this.pin.update((p) => p.slice(0, -1));
  }

  enviar() {
    if (this.pin().length !== 4 || this.bloqueado()) return;
    this.cargando.set(true);
    this.errorMsg.set('');
    this.auth.verifyPin(this.pin()).subscribe({
      next: () => {
        this.cargando.set(false);
        this.verificado.emit();
      },
      error: (err) => {
        this.cargando.set(false);
        this.pin.set('');
        const estado = err?.error as Partial<EstadoPin> | undefined;
        if (estado && typeof estado.intentos_restantes === 'number') {
          this.aplicarEstado(estado as EstadoPin);
        }
        if (!this.bloqueado()) {
          this.errorMsg.set(err?.error?.detail || 'PIN incorrecto.');
        }
      },
    });
  }

  private aplicarEstado(estado: EstadoPin) {
    this.maxIntentos.set(estado.max_intentos);
    this.intentosRestantes.set(estado.intentos_restantes);
    if (estado.bloqueado && estado.segundos_restantes > 0) {
      this.iniciarBloqueo(estado.segundos_restantes);
    }
  }

  private iniciarBloqueo(segundos: number) {
    this.detenerTemporizador();
    this.errorMsg.set('');
    this.pin.set('');
    // Se calcula contra la hora de término para que el conteo no se desfase si la pestaña se pausa.
    const termina = Date.now() + segundos * 1000;
    this.segundosBloqueo.set(segundos);
    this.temporizador = setInterval(() => {
      const restantes = Math.max(0, Math.ceil((termina - Date.now()) / 1000));
      this.segundosBloqueo.set(restantes);
      if (restantes === 0) {
        this.detenerTemporizador();
        this.intentosRestantes.set(this.maxIntentos());
      }
    }, 1000);
  }

  private detenerTemporizador() {
    if (this.temporizador) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }
  }
}
