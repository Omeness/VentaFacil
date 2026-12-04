import { Injectable, signal } from '@angular/core';
import { ApiService } from './api.service';

/** Contador compartido de ventas "por anular", para que todas las vistas lo vean actualizado. */
@Injectable({ providedIn: 'root' })
export class PendientesService {
  readonly porAnularCount = signal(0);

  constructor(private api: ApiService) {}

  refrescar() {
    this.api.getVentasPorAnular().subscribe({
      next: (list) => this.porAnularCount.set(list.length),
      error: () => {},
    });
  }
}
