import { Injectable, computed, effect, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

export interface ItemVentaPendiente {
  producto_id: number;
  nombre: string;
  precio: number;
  cantidad: number;
}

export interface VentaPendiente {
  id_cliente: string;
  /** Hora del dispositivo al guardarla; solo de referencia (en la BD queda la hora de aprobación). */
  creada_en: string;
  medio_pago: string;
  medio_pago_nombre: string;
  items: ItemVentaPendiente[];
  total: number;
  /** pendiente: espera conexión · enviando: en curso · rechazada: el servidor la rechazó. */
  estado: 'pendiente' | 'enviando' | 'rechazada';
  error?: string;
}

/** Errores que indican falta de conexión o servidor caído: la venta se reintenta sola. */
function esErrorDeConexion(err: unknown): boolean {
  const status = err instanceof HttpErrorResponse ? err.status : 0;
  return status === 0 || status >= 500;
}

/**
 * Cola de ventas que no se pudieron enviar por falta de conexión.
 * Se guarda en localStorage por usuario y se envía sola al volver la conexión.
 * El envío es idempotente: el backend reconoce el id_cliente y no duplica la venta.
 */
@Injectable({ providedIn: 'root' })
export class VentasPendientesService {
  private static readonly PREFIJO = 'vf_ventas_pendientes_';
  private static readonly INTERVALO_MS = 20000;

  readonly ventas = signal<VentaPendiente[]>([]);
  readonly cantidad = computed(() => this.ventas().length);
  readonly total = computed(() => this.ventas().reduce((acc, v) => acc + v.total, 0));
  readonly sincronizando = signal(false);
  /** Aumenta cada vez que una venta pendiente llega al servidor, para que las vistas se recarguen. */
  readonly enviadas = signal(0);

  private usuarioId: number | null = null;

  constructor(
    private api: ApiService,
    private auth: AuthService
  ) {
    // Al cambiar de usuario (login / logout) se carga su propia cola.
    effect(() => {
      const usuario = this.auth.usuario();
      // Solo el usuario es dependencia del efecto; el resto no debe volver a dispararlo.
      untracked(() => {
        this.usuarioId = usuario?.id ?? null;
        this.ventas.set(this.leer());
        if (usuario) this.sincronizar();
      });
    });

    window.addEventListener('online', () => this.sincronizar());
    setInterval(() => this.sincronizar(), VentasPendientesService.INTERVALO_MS);
  }

  encolar(venta: Omit<VentaPendiente, 'estado' | 'error'>) {
    if (this.ventas().some((v) => v.id_cliente === venta.id_cliente)) return;
    this.actualizar((list) => [...list, { ...venta, estado: 'pendiente' }]);
  }

  /**
   * Envía la cola en orden. Si `incluirRechazadas`, también reintenta las que el servidor rechazó
   * (solo cuando el usuario lo pide desde Mis ventas).
   */
  async sincronizar(incluirRechazadas = false) {
    if (this.sincronizando() || !this.usuarioId || this.cantidad() === 0) return;
    if (!navigator.onLine) return;

    this.sincronizando.set(true);
    try {
      for (const venta of [...this.ventas()]) {
        if (venta.estado === 'rechazada' && !incluirRechazadas) continue;
        this.cambiarEstado(venta.id_cliente, { estado: 'enviando', error: undefined });
        try {
          await firstValueFrom(
            this.api.registrarVenta({
              items: venta.items.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad })),
              medio_pago: venta.medio_pago,
              id_cliente: venta.id_cliente,
            })
          );
          this.actualizar((list) => list.filter((v) => v.id_cliente !== venta.id_cliente));
          this.enviadas.update((n) => n + 1);
        } catch (err) {
          if (esErrorDeConexion(err)) {
            // Sigue sin conexión: se deja pendiente y se reintenta más tarde.
            this.cambiarEstado(venta.id_cliente, { estado: 'pendiente' });
            break;
          }
          if (err instanceof HttpErrorResponse && err.status === 401) {
            // La sesión expiró: la cola se conserva para cuando vuelva a ingresar.
            this.cambiarEstado(venta.id_cliente, { estado: 'pendiente' });
            break;
          }
          const detalle = err instanceof HttpErrorResponse ? err.error?.detail : null;
          this.cambiarEstado(venta.id_cliente, {
            estado: 'rechazada',
            error: detalle || 'El servidor no aceptó esta venta.',
          });
        }
      }
    } finally {
      this.sincronizando.set(false);
    }
  }

  private cambiarEstado(idCliente: string, cambios: Partial<VentaPendiente>) {
    this.actualizar((list) => list.map((v) => (v.id_cliente === idCliente ? { ...v, ...cambios } : v)));
  }

  private actualizar(fn: (list: VentaPendiente[]) => VentaPendiente[]) {
    const nueva = fn(this.ventas());
    this.ventas.set(nueva);
    if (this.usuarioId === null) return;
    const clave = VentasPendientesService.PREFIJO + this.usuarioId;
    if (nueva.length === 0) {
      localStorage.removeItem(clave);
    } else {
      localStorage.setItem(clave, JSON.stringify(nueva));
    }
  }

  private leer(): VentaPendiente[] {
    if (this.usuarioId === null) return [];
    try {
      const raw = localStorage.getItem(VentasPendientesService.PREFIJO + this.usuarioId);
      const list: VentaPendiente[] = raw ? JSON.parse(raw) : [];
      // Si la app se cerró a mitad de un envío, esa venta vuelve a quedar pendiente.
      return list.map((v) => (v.estado === 'enviando' ? { ...v, estado: 'pendiente' } : v));
    } catch {
      return [];
    }
  }
}
