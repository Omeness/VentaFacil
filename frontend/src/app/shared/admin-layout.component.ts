import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, fromEvent, interval, merge } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { PendientesService } from '../core/pendientes.service';
import { VentasPendientesService } from '../core/ventas-pendientes.service';
import { AvisoSalidaModalComponent } from './aviso-salida-modal.component';
import { PinModalComponent } from './pin-modal.component';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PinModalComponent, AvisoSalidaModalComponent],
  template: `
    <div class="d-flex min-vh-100 bg-white">
      <!-- Sidebar Desktop -->
      <aside class="admin-sidebar d-none d-md-flex flex-column justify-content-between border-end p-3">
        <div>
          <div class="d-flex align-items-center gap-2 mb-4 px-2 pt-1">
            <span class="vf-logo-box">VF</span>
            <span class="fw-bold fs-6">Venta Fácil</span>
          </div>

          <nav class="nav flex-column gap-1">
            <a
              class="nav-link vf-nav-item"
              routerLink="/admin/inicio"
              routerLinkActive="active"
            >
              Inicio
            </a>
            <a
              class="nav-link vf-nav-item"
              routerLink="/admin/vender"
              routerLinkActive="active"
            >
              Nueva venta
            </a>
            <a
              class="nav-link vf-nav-item"
              routerLink="/admin/mis-ventas"
              routerLinkActive="active"
            >
              Mis ventas
            </a>
            <a
              class="nav-link vf-nav-item"
              routerLink="/admin/resumen"
              routerLinkActive="active"
            >
              Resumen
            </a>
            <a
              class="nav-link vf-nav-item"
              routerLink="/admin/historial"
              routerLinkActive="active"
            >
              Historial
            </a>
            <!-- Submenú Gestión -->
            <button
              type="button"
              class="nav-link vf-nav-item d-flex align-items-center justify-content-between text-start border-0 bg-transparent w-100"
              [class.vf-nav-group-active]="enGestion()"
              [attr.aria-expanded]="gestionAbierta()"
              (click)="alternarGestion()"
            >
              <span class="d-inline-flex align-items-center gap-2">
                <i class="bi bi-gear"></i>
                Gestión
              </span>
              <span class="d-inline-flex align-items-center gap-1">
                @if (!gestionAbierta() && porAnularCount() > 0) {
                  <span class="badge rounded-pill bg-vf-badge">{{ porAnularCount() }}</span>
                }
                @if (!auth.gestionDesbloqueada()) {
                  <i class="bi bi-lock small text-muted"></i>
                }
                <i class="bi small" [class.bi-chevron-down]="gestionAbierta()" [class.bi-chevron-right]="!gestionAbierta()"></i>
              </span>
            </button>
            @if (gestionAbierta()) {
              <div class="vf-submenu d-flex flex-column gap-1">
                <a
                  class="nav-link vf-nav-item d-flex align-items-center justify-content-between"
                  routerLink="/admin/anulaciones"
                  routerLinkActive="active"
                >
                  <span>Revisión de<br />anulaciones</span>
                  @if (porAnularCount() > 0) {
                    <span class="badge rounded-pill bg-vf-badge">{{ porAnularCount() }}</span>
                  }
                </a>
                <a class="nav-link vf-nav-item" routerLink="/admin/menu" routerLinkActive="active">Menú</a>
                <a class="nav-link vf-nav-item" routerLink="/admin/equipo" routerLinkActive="active">Equipo</a>
              </div>
            }
          </nav>
        </div>

        <div class="border-top pt-3 px-2">
          <div class="fw-semibold small">{{ auth.usuario()?.nombre }}</div>
          <div class="text-muted small mb-2">Administradora</div>
          <button
            type="button"
            class="btn btn-link text-vf-primary text-decoration-none p-0 small fw-medium"
            (click)="salir()"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <!-- Main content -->
      <div class="flex-grow-1 d-flex flex-column min-w-0">
        <!-- Mobile top bar -->
        <header class="d-md-none d-flex align-items-center justify-content-between border-bottom px-3 py-2 bg-white sticky-top">
          <div class="d-flex align-items-center gap-2">
            <span class="vf-logo-box" style="width:34px;height:34px;font-size:0.7rem;">VF</span>
            <span class="fw-bold">Venta Fácil</span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <a routerLink="/admin/inicio" class="btn btn-sm btn-vf-outline">Inicio</a>
            <a routerLink="/admin/vender" class="btn btn-sm btn-vf-primary">Vender</a>
            <button type="button" class="btn btn-sm btn-vf-outline" (click)="menuMovilAbierto.set(!menuMovilAbierto())">
              <i class="bi bi-list"></i>
            </button>
          </div>
        </header>

        @if (menuMovilAbierto()) {
          <div class="d-md-none border-bottom bg-light p-3">
            <div class="d-flex flex-wrap gap-2">
              <a routerLink="/admin/mis-ventas" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">Mis ventas</a>
              <a routerLink="/admin/resumen" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">Resumen</a>
              <a routerLink="/admin/historial" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">Historial</a>
              <button (click)="salir()" class="btn btn-sm btn-outline-danger">Salir</button>
            </div>
            <button
              type="button"
              class="btn btn-link text-decoration-none p-0 small fw-semibold text-muted mt-3 mb-2 d-inline-flex align-items-center gap-1"
              [attr.aria-expanded]="gestionAbierta()"
              (click)="alternarGestion()"
            >
              <i class="bi bi-gear"></i>Gestión
              @if (!auth.gestionDesbloqueada()) {
                <i class="bi bi-lock"></i>
              }
              <i class="bi" [class.bi-chevron-down]="gestionAbierta()" [class.bi-chevron-right]="!gestionAbierta()"></i>
            </button>
            @if (gestionAbierta()) {
              <div class="d-flex flex-wrap gap-2">
                <a routerLink="/admin/anulaciones" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">
                  Anulaciones ({{ porAnularCount() }})
                </a>
                <a routerLink="/admin/menu" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">Menú</a>
                <a routerLink="/admin/equipo" (click)="menuMovilAbierto.set(false)" class="btn btn-sm btn-vf-outline">Equipo</a>
              </div>
            }
          </div>
        }

        <main class="flex-grow-1 p-3 p-md-4">
          <router-outlet />
        </main>
      </div>
    </div>

    @if (pidiendoPin()) {
      <app-pin-modal
        seccionNombre="Gestión"
        (verificado)="alVerificarPin()"
        (cancelar)="pidiendoPin.set(false)"
      />
    }

    @if (avisoSalida()) {
      <app-aviso-salida-modal
        (cancelar)="avisoSalida.set(false)"
        (confirmar)="avisoSalida.set(false); auth.logout()"
      />
    }
  `,
  styles: `
    .admin-sidebar {
      width: 230px;
      flex-shrink: 0;
      background-color: #FFFFFF;
      position: sticky;
      top: 0;
      height: 100vh;
    }
    .vf-nav-item {
      color: #374151;
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 0.93rem;
      font-weight: 500;
      line-height: 1.25;
    }
    .vf-nav-item:hover {
      background-color: #F9FAFB;
      color: #111827;
    }
    .vf-nav-item.active {
      background-color: var(--vf-primary-soft);
      color: var(--vf-primary);
      font-weight: 600;
    }
    .vf-nav-group-active {
      color: var(--vf-primary);
      font-weight: 600;
    }
    .vf-submenu {
      margin-left: 14px;
      padding-left: 8px;
      border-left: 2px solid #F3F4F6;
    }
    .bg-vf-badge {
      background-color: var(--vf-primary);
      color: #fff;
      font-size: 0.72rem;
    }
  `,
})
export class AdminLayoutComponent implements OnInit {
  rutaActual = signal('');
  pidiendoPin = signal(false);
  menuMovilAbierto = signal(false);
  gestionAbierta = signal(false);

  private readonly rutasGestion = ['/admin/anulaciones', '/admin/menu', '/admin/equipo'];
  enGestion = computed(() => this.rutasGestion.includes(this.rutaActual()));
  private pendientes = inject(PendientesService);
  private colaOffline = inject(VentasPendientesService);
  porAnularCount = this.pendientes.porAnularCount;

  constructor(
    public auth: AuthService,
    private router: Router
  ) {
    this.rutaActual.set(this.router.url);
    if (this.enGestion() && this.auth.gestionDesbloqueada()) this.gestionAbierta.set(true);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.rutaActual.set(e.urlAfterRedirects);
        if (this.enGestion()) {
          this.gestionAbierta.set(true);
        } else {
          // Al salir de Gestión se cierra el submenú y se vuelve a bloquear.
          this.gestionAbierta.set(false);
          this.auth.gestionDesbloqueada.set(false);
        }
        this.cargarPendientes();
      });

    // Las solicitudes de los vendedores llegan desde otros dispositivos: se consulta
    // periódicamente y también al volver a la pestaña, para que el contador no quede atrasado.
    merge(
      interval(AdminLayoutComponent.INTERVALO_PENDIENTES),
      fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible'))
    )
      .pipe(
        filter(() => document.visibilityState === 'visible'),
        takeUntilDestroyed()
      )
      .subscribe(() => this.cargarPendientes());
  }

  ngOnInit() {
    this.cargarPendientes();
  }

  /** Cada cuánto se consulta si hay nuevas solicitudes de anulación (ms). */
  private static readonly INTERVALO_PENDIENTES = 15000;

  cargarPendientes() {
    this.pendientes.refrescar();
  }

  /** Abre el submenú Gestión (pidiendo el PIN si está bloqueado) o lo cierra. */
  alternarGestion() {
    if (this.gestionAbierta()) {
      this.gestionAbierta.set(false);
      // Al cerrar Gestión fuera de sus secciones, se vuelve a bloquear.
      if (!this.enGestion()) this.auth.gestionDesbloqueada.set(false);
      return;
    }
    if (this.auth.gestionDesbloqueada()) {
      this.gestionAbierta.set(true);
      return;
    }
    this.pidiendoPin.set(true);
  }

  avisoSalida = signal(false);

  /** Cierra sesión, avisando antes si quedan ventas guardadas sin conexión. */
  salir() {
    if (this.colaOffline.cantidad() > 0) {
      this.avisoSalida.set(true);
      return;
    }
    this.auth.logout();
  }

  alVerificarPin() {
    this.pidiendoPin.set(false);
    this.auth.gestionDesbloqueada.set(true);
    this.gestionAbierta.set(true);
  }
}
