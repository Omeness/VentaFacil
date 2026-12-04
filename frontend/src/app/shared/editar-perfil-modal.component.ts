import { Component, EventEmitter, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';

type Pestana = 'pin' | 'password';

@Component({
  selector: 'app-editar-perfil-modal',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="modal-backdrop-custom d-flex align-items-center justify-content-center p-3" (click)="cerrar()">
      <div
        class="bg-white rounded-4 p-4 shadow-lg w-100"
        style="max-width: 420px;"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-editar-perfil"
        (click)="$event.stopPropagation()"
      >
        <div class="d-flex justify-content-between align-items-start mb-3">
          <div>
            <h5 id="titulo-editar-perfil" class="fw-bold mb-1">Editar perfil</h5>
            <div class="text-muted small">{{ auth.usuario()?.nombre }}</div>
          </div>
          <button type="button" class="btn-close" aria-label="Cerrar" [disabled]="guardando()" (click)="cerrar()"></button>
        </div>

        <div class="btn-group w-100 mb-4" role="tablist">
          <button
            type="button"
            role="tab"
            class="btn btn-sm"
            [class.btn-vf-primary]="pestana() === 'pin'"
            [class.btn-vf-outline]="pestana() !== 'pin'"
            [attr.aria-selected]="pestana() === 'pin'"
            [disabled]="guardando()"
            (click)="cambiarPestana('pin')"
          >
            Cambiar PIN
          </button>
          <button
            type="button"
            role="tab"
            class="btn btn-sm"
            [class.btn-vf-primary]="pestana() === 'password'"
            [class.btn-vf-outline]="pestana() !== 'password'"
            [attr.aria-selected]="pestana() === 'password'"
            [disabled]="guardando()"
            (click)="cambiarPestana('password')"
          >
            Cambiar contraseña
          </button>
        </div>

        @if (exitoMsg()) {
          <div class="alert alert-success small py-2 mb-3" role="status">
            <i class="bi bi-check-circle me-1"></i>{{ exitoMsg() }}
          </div>
          <button type="button" class="btn btn-vf-primary w-100" (click)="cerrar()">Listo</button>
        } @else {
          <form (ngSubmit)="guardar()" autocomplete="off">
            @if (pestana() === 'pin') {
              <div class="mb-3">
                <label class="form-label fw-medium small" for="pin-nuevo">Nuevo PIN</label>
                <input
                  id="pin-nuevo"
                  type="password"
                  inputmode="numeric"
                  maxlength="4"
                  class="form-control rounded-3"
                  placeholder="4 dígitos"
                  [(ngModel)]="pinNuevo"
                  name="pinNuevo"
                  autocomplete="off"
                />
              </div>
              <div class="mb-3">
                <label class="form-label fw-medium small" for="pin-confirmar">Confirmar nuevo PIN</label>
                <input
                  id="pin-confirmar"
                  type="password"
                  inputmode="numeric"
                  maxlength="4"
                  class="form-control rounded-3"
                  [(ngModel)]="pinConfirmar"
                  name="pinConfirmar"
                  autocomplete="off"
                />
              </div>
            } @else {
              <div class="mb-3">
                <label class="form-label fw-medium small" for="password-nueva">Nueva contraseña</label>
                <input
                  id="password-nueva"
                  type="password"
                  class="form-control rounded-3"
                  placeholder="Mínimo 6 caracteres"
                  [(ngModel)]="passwordNueva"
                  name="passwordNueva"
                  autocomplete="new-password"
                />
              </div>
              <div class="mb-3">
                <label class="form-label fw-medium small" for="password-confirmar">Confirmar nueva contraseña</label>
                <input
                  id="password-confirmar"
                  type="password"
                  class="form-control rounded-3"
                  [(ngModel)]="passwordConfirmar"
                  name="passwordConfirmar"
                  autocomplete="new-password"
                />
                <div class="form-text">Se cerrarán tus sesiones abiertas en otros dispositivos.</div>
              </div>
            }

            <div class="mb-3 pt-2 border-top">
              <label class="form-label fw-medium small mt-2" for="password-actual">Contraseña actual</label>
              <input
                id="password-actual"
                type="password"
                class="form-control rounded-3"
                [(ngModel)]="passwordActual"
                name="passwordActual"
                autocomplete="current-password"
              />
              <div class="form-text">Por seguridad, confirma que eres tú.</div>
            </div>

            @if (errorMsg()) {
              <div class="alert alert-danger small py-2 mb-3" role="alert">{{ errorMsg() }}</div>
            }

            <div class="d-flex gap-2">
              <button type="button" class="btn btn-vf-outline flex-fill" [disabled]="guardando()" (click)="cerrar()">
                Cancelar
              </button>
              <button type="submit" class="btn btn-vf-primary flex-fill fw-semibold" [disabled]="guardando()">
                {{ guardando() ? 'Guardando...' : pestana() === 'pin' ? 'Guardar PIN' : 'Guardar contraseña' }}
              </button>
            </div>
          </form>
        }
      </div>
    </div>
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
export class EditarPerfilModalComponent {
  @Output() cerrado = new EventEmitter<void>();

  pestana = signal<Pestana>('pin');
  guardando = signal(false);
  errorMsg = signal('');
  exitoMsg = signal('');

  passwordActual = '';
  pinNuevo = '';
  pinConfirmar = '';
  passwordNueva = '';
  passwordConfirmar = '';

  constructor(
    private api: ApiService,
    public auth: AuthService
  ) {}

  cambiarPestana(p: Pestana) {
    this.pestana.set(p);
    this.limpiar();
  }

  cerrar() {
    if (this.guardando()) return;
    this.cerrado.emit();
  }

  guardar() {
    this.errorMsg.set('');
    const error = this.validar();
    if (error) {
      this.errorMsg.set(error);
      return;
    }

    const peticion =
      this.pestana() === 'pin'
        ? this.api.cambiarPin({ password_actual: this.passwordActual, pin_nuevo: this.pinNuevo })
        : this.api.cambiarPassword({ password_actual: this.passwordActual, password_nueva: this.passwordNueva });

    this.guardando.set(true);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        const mensaje = this.pestana() === 'pin' ? 'Tu PIN se actualizó.' : 'Tu contraseña se actualizó.';
        this.limpiar();
        this.exitoMsg.set(mensaje);
      },
      error: (err) => {
        this.guardando.set(false);
        this.passwordActual = '';
        if (err?.status === 429) {
          // El backend bloqueó la cuenta y cerró las sesiones: se vuelve al login.
          alert(err?.error?.detail || 'Demasiados intentos fallidos. Tu sesión se cerró.');
          this.auth.limpiarSesion();
          return;
        }
        this.errorMsg.set(err?.error?.detail || 'No se pudo guardar el cambio. Intenta nuevamente.');
      },
    });
  }

  private validar(): string {
    if (this.pestana() === 'pin') {
      if (!/^\d{4}$/.test(this.pinNuevo)) return 'El PIN debe tener exactamente 4 dígitos.';
      if (this.pinNuevo !== this.pinConfirmar) return 'Los PIN no coinciden.';
    } else {
      if (this.passwordNueva.length < 6) return 'La nueva contraseña debe tener al menos 6 caracteres.';
      if (this.passwordNueva !== this.passwordConfirmar) return 'Las contraseñas no coinciden.';
    }
    if (!this.passwordActual) return 'Ingresa tu contraseña actual.';
    return '';
  }

  private limpiar() {
    this.passwordActual = '';
    this.pinNuevo = '';
    this.pinConfirmar = '';
    this.passwordNueva = '';
    this.passwordConfirmar = '';
    this.errorMsg.set('');
    this.exitoMsg.set('');
  }
}
