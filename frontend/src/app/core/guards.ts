import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.estaAutenticado()) {
    router.navigate(['/login']);
    return false;
  }
  return true;
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.estaAutenticado()) {
    router.navigate(['/login']);
    return false;
  }
  if (!auth.esAdmin()) {
    router.navigate(['/vender']);
    return false;
  }
  return true;
};

/** Protege las secciones de Gestión (anulaciones, menú, equipo): requieren el PIN ingresado. */
export const gestionGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.gestionDesbloqueada()) {
    router.navigate(['/admin/inicio']);
    return false;
  }
  return true;
};
