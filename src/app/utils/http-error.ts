import { HttpErrorResponse } from '@angular/common/http';

export function getUserFriendlyError(err: unknown, fallback: string): string {
  const e = err as any;
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'No se pudo conectar con el servidor. Verifique su conexión o intente nuevamente.';
    if (e.status === 401) return 'No autorizado.';
    if (e.status === 403) return 'No tiene permisos para realizar esta acción.';
    if (e.status === 404) return 'No se encontró la información solicitada.';
    if (e.status >= 500) return 'Ocurrió un problema en el servidor. Intente nuevamente en unos minutos.';

    const apiMsg = e.error?.message || e.error?.error || e.message;
    if (typeof apiMsg === 'string' && apiMsg.trim()) return apiMsg;
  }

  if (typeof e?.message === 'string' && e.message.trim()) return e.message;
  return fallback;
}


