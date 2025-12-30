import { Injectable } from '@angular/core';

export type PatientVerificationStatus = 'Verificado' | 'No verificado';

export interface KnownClinic {
  alias: string;
  nombre: string;
  status: PatientVerificationStatus;
  pacienteId?: number;
}

export interface PatientProfileDraft {
  nombres?: string;
  apellidos?: string;
  email?: string;
  telefono?: string;
  edad?: number;
  sexo?: 'Masculino' | 'Femenino' | 'Otro';
}

export interface PatientSession {
  cedula: string; // e.g. V25418500
  knownClinics: KnownClinic[];
  favoriteClinicAlias?: string;
  profileDraft?: PatientProfileDraft;
}

const STORAGE_KEY = 'medicalassistant_session_v1';
const FAVORITE_KEY_PREFIX = 'medicalassistant_favorite_clinic_';

@Injectable({ providedIn: 'root' })
export class SessionService {
  setSession(session: PatientSession) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  getSession(): PatientSession | null {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PatientSession;
    } catch {
      return null;
    }
  }

  clear() {
    sessionStorage.removeItem(STORAGE_KEY);
  }

  upsertKnownClinic(clinic: KnownClinic) {
    const s = this.getSession();
    if (!s) return;
    const idx = s.knownClinics.findIndex(c => c.alias === clinic.alias);
    if (idx >= 0) s.knownClinics[idx] = { ...s.knownClinics[idx], ...clinic };
    else s.knownClinics.push(clinic);
    this.setSession(s);
  }

  setProfileDraft(draft: PatientProfileDraft) {
    const s = this.getSession();
    if (!s) return;
    s.profileDraft = { ...(s.profileDraft || {}), ...draft };
    this.setSession(s);
  }

  getFavoriteClinicAlias(): string | undefined {
    const s = this.getSession();
    if (!s) return undefined;
    return s.favoriteClinicAlias || this.getFavoriteClinicAliasForCedula(s.cedula);
  }

  setFavoriteClinicAlias(alias: string) {
    const s = this.getSession();
    if (!s) return;
    s.favoriteClinicAlias = alias;
    this.setSession(s);
    this.setFavoriteClinicAliasForCedula(s.cedula, alias);
  }

  getFavoriteClinicAliasForCedula(cedula: string): string | undefined {
    const key = `${FAVORITE_KEY_PREFIX}${cedula}`;
    const raw = localStorage.getItem(key);
    return raw || undefined;
  }

  setFavoriteClinicAliasForCedula(cedula: string, alias: string) {
    const key = `${FAVORITE_KEY_PREFIX}${cedula}`;
    localStorage.setItem(key, alias);
  }
}


