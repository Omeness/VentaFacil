/**
 * Fecha local en formato AAAA-MM-DD.
 *
 * No usar toISOString() para esto: convierte a UTC y en Chile, después de las
 * 21:00 (o 20:00 en invierno), entrega la fecha del día siguiente.
 */
export function fechaLocal(d: Date = new Date()): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
