import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DirectoryApiService } from '../../services/directory-api.service';
import { SessionService } from '../../services/session.service';
import { AlertComponent } from '../../shared/alert.component';
import { getUserFriendlyError } from '../../utils/http-error';
import { finalize, timeout } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, AlertComponent],
  template: `
    <div class="page">
      <div class="card">
        <div class="login-header">
          <div class="logo">
            <img src="logos/clinica/logo.webp" alt="Logo" class="logo-image" />
            <p>Centro Médico Especializado</p>
          </div>
        </div>

        <div class="brand">
          <div class="brand__title">Portal de Autogestión</div>
          <div class="brand__sub">Ingrese su cédula para continuar</div>
        </div>

        <app-alert
          [type]="alertType"
          [title]="alertTitle"
          [message]="alertMessage"
          (close)="clearAlert()"
        />

        <form (ngSubmit)="onSubmit()" #f="ngForm" class="form">
          <div class="row">
            <div class="field field--small">
              <label>Tipo</label>
              <select [(ngModel)]="prefijo" name="prefijo" required>
                <option value="V">V</option>
                <option value="P">P</option>
              </select>
            </div>
            <div class="field">
              <label>Número de cédula</label>
              <input
                type="text"
                name="numero"
                [(ngModel)]="numeroCedula"
                required
                [disabled]="loading"
                placeholder="Ej: 25418500"
              />
            </div>
          </div>

          <button class="btn" type="submit" [disabled]="!f.valid || loading">
            {{ loading ? 'Verificando...' : 'Continuar' }}
          </button>
        </form>

        <div *ngIf="matches.length" class="matches">
          <div class="matches__title">Clínicas encontradas</div>
          <div class="match" *ngFor="let m of matches">
            <div class="match__left">
              <div class="match__name">{{ m.clinica_nombre }}</div>
              <div class="match__sub">{{ m.status }}</div>
            </div>
          </div>
        </div>

        <div class="copyright">
          <p>&copy; {{ currentYear }} CODES-LABS. Todos los derechos reservados.</p>
        </div>
      </div>
    </div>
  `,
  styles: [`
    /* Match DemoMed login palette */
    .page{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;background:linear-gradient(135deg,rgba(122,156,198,.8) 0%,rgba(90,122,154,.8) 100%)}
    .card{width:100%;max-width:520px;background:#fff;border-radius:1rem;padding:20px;box-shadow:0 20px 40px rgba(0,0,0,.1)}
    .login-header{text-align:center;margin-bottom:10px}
    .logo-image{width:96px;height:auto;margin-bottom:10px;background:transparent;mix-blend-mode:multiply}
    .logo p{color:#6b7280;margin:0.5rem 0 0 0;font-size:1rem;font-weight:600}
    .brand{margin-bottom:14px}
    .brand__title{font-size:20px;font-weight:800}
    .brand__sub{color:rgba(0,0,0,.65);margin-top:4px}
    .form{margin-top:14px;display:flex;flex-direction:column;gap:12px}
    .row{display:flex;gap:10px}
    .field{display:flex;flex-direction:column;gap:6px;flex:1}
    .field--small{flex:0 0 90px}
    label{font-size:12px;font-weight:700;color:rgba(0,0,0,.7)}
    input,select{border:2px solid #e5e7eb;border-radius:.5rem;padding:.75rem;font-size:1rem;transition:border-color .2s ease}
    input:focus,select:focus{outline:none;border-color:#7A9CC6;box-shadow:0 0 0 3px rgba(122,156,198,.1)}
    .btn{border:0;border-radius:.5rem;padding:.75rem 1.5rem;font-weight:700;cursor:pointer;background:linear-gradient(135deg,#7A9CC6 0%,#5A7A9A 100%);color:#fff;transition:all .2s ease;margin-top:1rem}
    .btn:hover:not([disabled]){transform:translateY(-2px);box-shadow:0 10px 20px rgba(122,156,198,.3)}
    .btn[disabled]{opacity:.65;cursor:not-allowed}
    .btn--outline{background:#fff;color:#111;border:1px solid rgba(0,0,0,.14);margin-top:0}
    .matches{margin-top:16px;display:flex;flex-direction:column;gap:10px}
    .matches__title{font-weight:800}
    .match{display:flex;align-items:center;justify-content:space-between;border:1px solid rgba(0,0,0,.10);border-radius:12px;padding:10px 12px;background:rgba(0,0,0,.02)}
    .match__name{font-weight:800}
    .match__sub{color:rgba(0,0,0,.65);font-size:12px}
    .copyright{text-align:center;margin-top:16px;padding-top:12px;border-top:1px solid #e5e7eb}
    .copyright p{color:#6b7280;font-size:.75rem;margin:0;font-weight:400}
  `]
})
export class LoginComponent {
  prefijo: 'V' | 'P' = 'V';
  numeroCedula = '';
  currentYear = new Date().getFullYear();

  loading = false;

  matches: Array<{ clinica_alias: string; clinica_nombre: string; status: 'Verificado' | 'No verificado' }> = [];

  alertType: 'success' | 'error' | 'info' = 'info';
  alertTitle = '';
  alertMessage = '';

  constructor(
    private api: DirectoryApiService,
    private session: SessionService,
    private router: Router
  ) {}

  clearAlert() {
    this.alertTitle = '';
    this.alertMessage = '';
  }

  private setAlert(type: 'success' | 'error' | 'info', title: string, message: string) {
    this.alertType = type;
    this.alertTitle = title;
    this.alertMessage = message;
  }

  private buildCedula(): string {
    const digits = (this.numeroCedula || '').replace(/[^\d]/g, '');
    return `${this.prefijo}${digits}`;
  }

  onSubmit() {
    this.clearAlert();
    this.matches = [];

    const cedula = this.buildCedula();
    if (!/^[VP]\d{7,10}$/.test(cedula)) {
      this.setAlert('error', 'Datos inválidos', 'Ingrese una cédula válida (7 a 10 dígitos).');
      return;
    }

    this.loading = true;
    this.api.resolvePatient({ cedula }).pipe(
      timeout(10000),
      finalize(() => {
        this.loading = false;
      })
    ).subscribe({
      next: (resp) => {
        if (resp.status !== 'success' || !resp.data) {
          this.setAlert('error', 'No fue posible verificar', resp.message || 'Intente nuevamente.');
          return;
        }

        const rawMatches: any[] = (resp.data as any).matches || [];
        const normalizedMatches = rawMatches
          .map((m: any) => {
            const clinica_alias = m?.clinica_alias;
            const clinica_nombre = m?.nombre_clinica || m?.clinica_nombre || m?.nombre || clinica_alias;

            // Upstream formats supported:
            // - { data: { paciente_id, ... } }
            // - { data: { paciente: { id, nombres, apellidos } } }
            // - { data: { patients: [{ id, nombres, apellidos, ...}] } }  <-- DemoMed external
            const firstPatient = Array.isArray(m?.data?.patients) ? m.data.patients[0] : null;
            const pacienteId =
              m?.data?.paciente_id ??
              m?.data?.paciente?.id ??
              firstPatient?.id ??
              m?.data?.id;

            const nombres =
              m?.data?.paciente?.nombres ??
              firstPatient?.nombres ??
              m?.data?.paciente_nombre ??
              m?.data?.nombres;

            const apellidos =
              m?.data?.paciente?.apellidos ??
              firstPatient?.apellidos ??
              m?.data?.paciente_apellidos ??
              m?.data?.apellidos;

            return { clinica_alias, clinica_nombre, pacienteId, nombres, apellidos };
          })
          .filter((m: any) => !!m.clinica_alias);

        this.matches = normalizedMatches.map(m => ({
          clinica_alias: m.clinica_alias,
          clinica_nombre: m.clinica_nombre,
          status: 'Verificado'
        }));

        this.session.setSession({
          cedula,
          knownClinics: normalizedMatches.map(m => ({
            alias: m.clinica_alias,
            nombre: m.clinica_nombre,
            status: 'Verificado',
            pacienteId: m.pacienteId
          })),
          profileDraft: {
            nombres: normalizedMatches.find(m => m.nombres)?.nombres,
            apellidos: normalizedMatches.find(m => m.apellidos)?.apellidos
          }
        });

        // Siempre ir al dashboard al presionar "Continuar"
        if (!normalizedMatches.length) {
          this.setAlert('info', 'Sin coincidencias', 'No se encontró en clínicas. Complete sus datos en el dashboard para solicitar una consulta.');
        }
        // Clínica favorita:
        // - si el usuario ya tenía una favorita guardada, mantenerla (si existe en la lista)
        // - si solo hay una coincidencia, usarla como favorita
        const savedFav = this.session.getFavoriteClinicAliasForCedula(cedula);
        const favIsValid = savedFav && normalizedMatches.some(m => m.clinica_alias === savedFav);
        if (favIsValid) {
          this.session.setFavoriteClinicAlias(savedFav!);
        } else if (normalizedMatches.length === 1) {
          this.session.setFavoriteClinicAlias(normalizedMatches[0].clinica_alias);
        }
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        const isTimeout = (err as any)?.name === 'TimeoutError';
        const msg = isTimeout
          ? 'La verificación está tardando más de lo normal. Intente nuevamente.'
          : getUserFriendlyError(err, 'No se pudo verificar la cédula.');
        console.error('resolvePatient error', err);
        this.setAlert('error', 'Error', msg);
      }
    });
  }

  // Se mantiene el helper por si luego queremos permitir seleccionar clínica desde login.
  enter(clinicaAlias: string) {
    this.session.setFavoriteClinicAlias(clinicaAlias);
    this.router.navigate(['/dashboard']);
  }
}


