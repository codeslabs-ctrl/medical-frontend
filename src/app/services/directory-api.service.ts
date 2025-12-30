import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface Clinica {
  id: number;
  alias: string;
  nombre: string;
  activo: boolean;
}

export interface ResolvePatientRequest {
  cedula: string; // V25418500
}

export interface ResolvePatientResult {
  cedula: string;
  matches: Array<{
    clinica_alias: string;
    clinica_nombre: string;
    status: 'Verificado' | 'No verificado';
    paciente_id?: number;
    paciente_nombre?: string;
    paciente_apellidos?: string;
  }>;
}

@Injectable({ providedIn: 'root' })
export class DirectoryApiService {
  /**
   * For both local and production deployments, we call relative /api
   * (served by Apache proxy to backend:3003). For local dev, use ng serve
   * with a proxy config mapping /api -> http://localhost:3003.
   */
  private readonly apiBase = '/api';

  constructor(private http: HttpClient) {}

  getClinicas(): Observable<ApiResponse<Clinica[]>> {
    return this.http.get<ApiResponse<Clinica[]>>(`${this.apiBase}/clinicas`);
  }

  resolvePatient(payload: ResolvePatientRequest): Observable<ApiResponse<ResolvePatientResult>> {
    return this.http.post<ApiResponse<ResolvePatientResult>>(`${this.apiBase}/resolve/patient`, payload);
  }

  proxyGet<T>(clinicaAlias: string, capabilityKey: string, query?: Record<string, any>): Observable<ApiResponse<T>> {
    let params = new HttpParams();
    if (query) {
      Object.entries(query).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        params = params.set(k, String(v));
      });
    }
    return this.http.get<ApiResponse<T>>(`${this.apiBase}/proxy/${clinicaAlias}/${capabilityKey}`, { params });
  }

  proxyPost<T>(clinicaAlias: string, capabilityKey: string, body: any): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(`${this.apiBase}/proxy/${clinicaAlias}/${capabilityKey}`, body);
  }

  proxyGetPdf(clinicaAlias: string, capabilityKey: string, query: Record<string, any>): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') return;
      params = params.set(k, String(v));
    });

    return this.http.get(`${this.apiBase}/proxy/${clinicaAlias}/${capabilityKey}`, {
      params,
      observe: 'response',
      responseType: 'blob'
    });
  }
}


