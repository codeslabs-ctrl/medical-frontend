import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DirectoryApiService, Clinica } from '../../services/directory-api.service';
import { SessionService, PatientSession, KnownClinic } from '../../services/session.service';
import { AlertComponent } from '../../shared/alert.component';
import { getUserFriendlyError } from '../../utils/http-error';
import { toE164OrNull } from '../../utils/phone';

type AlertType = 'success' | 'error' | 'info';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AlertComponent],
  template: `
    <div class="page">
      <div class="topbar">
        <div class="topbar__left">
          <div class="logo">MA</div>
          <div class="topbar__title">Portal de Autogestión</div>
        </div>
        <div class="topbar__right">
          <select class="clinic-select" *ngIf="clinicas.length" [(ngModel)]="activeClinicAlias" name="activeClinicAlias" (change)="onClinicChange()">
            <option *ngFor="let c of clinicas" [value]="c.clinica_alias">
              {{ c.nombre_clinica }}
            </option>
          </select>
          <button class="btn btn--ghost" type="button" (click)="logout()">Salir</button>
        </div>
      </div>

      <div class="container" *ngIf="session">
        <app-alert
          [type]="alertType"
          [title]="alertTitle"
          [message]="alertMessage"
          (close)="clearAlert()"
        />

        <div class="row">
          <div class="card">
            <div class="card__title">Identificación</div>
            <div><b>Cédula:</b> {{ session.cedula }}</div>
            <div *ngIf="activePatientName"><b>Paciente:</b> {{ activePatientName }}</div>
            <div class="muted" *ngIf="activeClinicAlias">
              Clínica seleccionada: <b>{{ activeClinicName }}</b> · Estado: <b>{{ activeClinicStatus }}</b>
            </div>
          </div>
        </div>

        <div class="card" *ngIf="needsPreRegistro">
          <div class="card__title">Pre-registro (mínimos datos)</div>
          <div class="muted">Esta clínica aún no tiene tu ficha. Completa los datos para enviar la solicitud.</div>

          <div class="form-grid">
            <div class="field">
              <label>Nombres *</label>
              <input [(ngModel)]="profile.nombres" name="nombres" />
            </div>
            <div class="field">
              <label>Apellidos *</label>
              <input [(ngModel)]="profile.apellidos" name="apellidos" />
            </div>
            <div class="field">
              <label>Email *</label>
              <input [(ngModel)]="profile.email" name="email" />
            </div>
            <div class="field">
              <label>Teléfono *</label>
              <input [(ngModel)]="profile.telefono" name="telefono" placeholder="+584141234567" />
            </div>
            <div class="field">
              <label>Edad *</label>
              <input type="number" [(ngModel)]="profile.edad" name="edad" />
            </div>
            <div class="field">
              <label>Sexo *</label>
              <select [(ngModel)]="profile.sexo" name="sexo">
                <option value="Femenino">Femenino</option>
                <option value="Masculino">Masculino</option>
                <option value="Otro">Otro</option>
              </select>
            </div>
          </div>

          <button class="btn" type="button" (click)="submitPreRegistro()" [disabled]="loading">
            {{ loading ? 'Enviando...' : 'Enviar pre-registro' }}
          </button>
        </div>

        <div class="row row--2" *ngIf="activeClinicStatus === 'Verificado'">
          <div class="card">
            <div class="card__title">Historial de Consultas</div>
            <div class="muted" *ngIf="!consultas.length && !loading">No hay consultas para mostrar.</div>
            <table *ngIf="consultas.length" class="table">
              <thead><tr><th>Clínica</th><th>Médico</th><th>Fecha</th><th>Estado</th><th style="width:120px">Acciones</th></tr></thead>
              <tbody>
                <tr *ngFor="let c of consultas">
                  <td>{{ c.clinica || activeClinicName }}</td>
                  <td>{{ c.medico || '-' }}</td>
                  <td>{{ c.fecha || '-' }}</td>
                  <td>{{ c.estado || '-' }}</td>
                  <td>
                    <button class="btn btn--outline" type="button" (click)="viewConsulta(c)">Ver</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="card">
            <div class="card__title">Solicitar Consulta Médica</div>
            <div class="muted">La solicitud queda “por agendar” por la clínica.</div>
            <div class="form-grid">
              <div class="field">
                <label>Especialidad *</label>
                <select [(ngModel)]="consultaForm.especialidadId" name="especialidadId">
                  <option [ngValue]="null">-- Seleccione --</option>
                  <option *ngFor="let e of especialidades" [ngValue]="e.id">{{ e.nombre }}</option>
                </select>
              </div>
              <div class="field">
                <label>Médico *</label>
                <select [(ngModel)]="consultaForm.medicoId" name="medicoId">
                  <option [ngValue]="null">-- Seleccione --</option>
                  <option *ngFor="let m of filteredMedicos()" [ngValue]="m.id">{{ m.nombre }}</option>
                </select>
              </div>
            </div>
            <button class="btn" type="button" (click)="submitConsulta()" [disabled]="loading">
              Solicitar
            </button>
          </div>
        </div>

        <div class="row row--2" *ngIf="activeClinicStatus === 'Verificado'">
          <div class="card">
            <div class="card__title">Informes Solicitados</div>
            <div class="muted" *ngIf="!informes.length && !loading">No hay informes para mostrar.</div>
            <table *ngIf="informes.length" class="table">
              <thead><tr><th>Fecha</th><th>Estado</th><th style="width:140px">Acciones</th></tr></thead>
              <tbody>
                <tr *ngFor="let r of informes">
                  <td>{{ r.fecha || '-' }}</td>
                  <td>{{ r.estado || '-' }}</td>
                  <td>
                    <button class="btn btn--outline" type="button"
                      (click)="downloadPdf(r)"
                      [disabled]="isDownloadingId === r.id">
                      {{ isDownloadingId === r.id ? 'Descargando...' : 'Ver' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="card">
            <div class="card__title">Solicitar Informe Médico</div>
            <div class="muted">Se genera cuando el médico lo emite.</div>
            <div class="field">
              <label>Motivo / observación</label>
              <input [(ngModel)]="informeForm.observacion" name="observacion" placeholder="Opcional" />
            </div>
            <button class="btn" type="button" (click)="submitInforme()" [disabled]="loading">
              Solicitar
            </button>
          </div>
        </div>

        <div class="card" *ngIf="activeClinicStatus !== 'Verificado'">
          <div class="card__title">Historial</div>
          <div class="muted">
            Para ver historial de consultas e informes, primero complete el pre-registro en la clínica seleccionada.
          </div>
        </div>

        <div class="modal" *ngIf="selectedConsulta">
          <div class="modal__overlay" (click)="closeConsulta()"></div>
          <div class="modal__card">
            <div class="modal__header">
              <div class="modal__title">Detalle de Consulta</div>
              <button class="btn btn--ghost" type="button" (click)="closeConsulta()">Cerrar</button>
            </div>
            <div class="modal__body">
              <pre>{{ selectedConsulta | json }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page{min-height:100vh;background:#f7f7fb}
    .topbar{position:sticky;top:0;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:14px 18px;background:#fff;border-bottom:1px solid rgba(0,0,0,.06)}
    .topbar__left{display:flex;align-items:center;gap:10px}
    .topbar__title{font-weight:900}
    .logo{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;background:linear-gradient(135deg,#7A9CC6 0%,#5A7A9A 100%)}
    .clinic-select{border:1px solid rgba(0,0,0,.16);border-radius:10px;padding:8px 10px;font-size:13px;margin-right:10px;background:#fff}
    .container{max-width:1120px;margin:0 auto;padding:18px;display:flex;flex-direction:column;gap:14px}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .row--2{grid-template-columns:1.2fr .8fr}
    @media (max-width:980px){.row,.row--2{grid-template-columns:1fr}}
    .card{background:#fff;border:1px solid rgba(0,0,0,.06);border-radius:14px;padding:14px}
    .card__title{font-weight:900;margin-bottom:8px}
    .muted{color:rgba(0,0,0,.65);font-size:12px;margin-top:6px}
    .field{display:flex;flex-direction:column;gap:6px;margin-top:8px}
    .form-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:10px}
    @media (max-width:700px){.form-grid{grid-template-columns:1fr}}
    label{font-size:12px;font-weight:800;color:rgba(0,0,0,.7)}
    input,select{border:1px solid rgba(0,0,0,.16);border-radius:10px;padding:10px 12px;font-size:14px}
    .btn{margin-top:10px;border:0;border-radius:12px;padding:10px 14px;font-weight:900;cursor:pointer;background:linear-gradient(135deg,#7A9CC6 0%,#5A7A9A 100%);color:#fff}
    .btn--outline{background:#fff;color:#111;border:1px solid rgba(0,0,0,.14)}
    .btn--ghost{background:transparent;color:#111;border:1px solid rgba(0,0,0,.12);padding:8px 12px;border-radius:10px;font-weight:800;cursor:pointer}
    .btn[disabled]{opacity:.65;cursor:not-allowed}
    .table{width:100%;border-collapse:collapse;margin-top:10px}
    .table th,.table td{border-bottom:1px solid rgba(0,0,0,.08);padding:8px 6px;text-align:left;font-size:13px}
    .table th{font-size:12px;color:rgba(0,0,0,.65);font-weight:900}
    .modal{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center}
    .modal__overlay{position:absolute;inset:0;background:rgba(0,0,0,.35)}
    .modal__card{position:relative;width:min(900px,92vw);max-height:82vh;overflow:auto;background:#fff;border-radius:16px;border:1px solid rgba(0,0,0,.08)}
    .modal__header{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid rgba(0,0,0,.08)}
    .modal__title{font-weight:900}
    .modal__body{padding:12px 14px}
    pre{white-space:pre-wrap;word-break:break-word;margin:0;font-size:12px}
  `]
})
export class DashboardComponent {
  session: PatientSession | null = null;
  clinicas: Clinica[] = [];
  activeClinicAlias = '';
  loading = false;

  alertType: AlertType = 'info';
  alertTitle = '';
  alertMessage = '';

  // minimal patient data draft
  profile: any = {
    nombres: '',
    apellidos: '',
    email: '',
    telefono: '',
    edad: 30,
    sexo: 'Femenino'
  };

  especialidades: Array<{ id: number; nombre: string }> = [];
  medicos: Array<{ id: number; nombre: string; especialidad_id?: number }> = [];

  consultas: any[] = [];
  informes: any[] = [];
  isDownloadingId: number | null = null;
  selectedConsulta: any | null = null;

  consultaForm: { especialidadId: number | null; medicoId: number | null } = { especialidadId: null, medicoId: null };
  informeForm: { observacion: string } = { observacion: '' };

  constructor(
    private api: DirectoryApiService,
    private sessionSvc: SessionService,
    private router: Router
  ) {}

  ngOnInit() {
    this.session = this.sessionSvc.getSession();
    if (!this.session) {
      this.router.navigate(['/login']);
      return;
    }

    // hydrate profile draft
    this.profile = {
      nombres: this.session.profileDraft?.nombres || '',
      apellidos: this.session.profileDraft?.apellidos || '',
      email: this.session.profileDraft?.email || '',
      telefono: this.session.profileDraft?.telefono || '',
      edad: this.session.profileDraft?.edad ?? 30,
      sexo: this.session.profileDraft?.sexo ?? 'Femenino'
    };

    this.loadClinicas();
  }

  clearAlert() {
    this.alertTitle = '';
    this.alertMessage = '';
  }

  private setAlert(type: AlertType, title: string, msg: string) {
    this.alertType = type;
    this.alertTitle = title;
    this.alertMessage = msg;
  }

  get activeClinicName(): string {
    return this.clinicas.find(c => c.clinica_alias === this.activeClinicAlias)?.nombre_clinica || this.activeClinicAlias;
  }

  private getKnownClinic(alias: string): KnownClinic | undefined {
    return this.session?.knownClinics.find(k => k.alias === alias);
  }

  get activeClinicStatus(): string {
    return this.getKnownClinic(this.activeClinicAlias)?.status || 'No verificado';
  }

  get activePatientName(): string {
    const clinic = this.getKnownClinic(this.activeClinicAlias);
    if (clinic?.status === 'Verificado' && (this.profile.nombres || this.profile.apellidos)) {
      return `${this.profile.nombres || ''} ${this.profile.apellidos || ''}`.trim();
    }
    return '';
  }

  get needsPreRegistro(): boolean {
    return this.activeClinicStatus !== 'Verificado';
  }

  loadClinicas() {
    this.loading = true;
    this.api.getClinicas().subscribe({
      next: (resp) => {
        if (resp.status !== 'success') {
          this.setAlert('error', 'Error', resp.message || 'No se pudieron cargar las clínicas.');
          this.loading = false;
          return;
        }
        this.clinicas = resp.data || [];

        const verified = this.session?.knownClinics.find(k => k.status === 'Verificado')?.alias;
        const favorite = this.sessionSvc.getFavoriteClinicAlias();
        this.activeClinicAlias = verified || favorite || this.clinicas[0]?.clinica_alias || '';

        if (this.activeClinicAlias) {
          this.sessionSvc.setFavoriteClinicAlias(this.activeClinicAlias);
          this.refreshContext();
        }
        this.loading = false;
      },
      error: (err) => {
        this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudieron cargar las clínicas.'));
        this.loading = false;
      }
    });
  }

  onClinicChange() {
    if (!this.activeClinicAlias) return;
    this.sessionSvc.setFavoriteClinicAlias(this.activeClinicAlias);
    this.refreshContext();
  }

  refreshContext() {
    if (!this.session || !this.activeClinicAlias) return;
    this.clearAlert();
    this.loadCatalogs();
    if (this.activeClinicStatus === 'Verificado') {
      this.loadConsultas();
      this.loadInformes();
    } else {
      this.consultas = [];
      this.informes = [];
    }
  }

  loadCatalogs() {
    // capability keys expected in directory.clinicas_config:
    // catalog_especialidades_get, catalog_medicos_get
    this.api.proxyGet<any>(this.activeClinicAlias, 'catalog_especialidades_get').subscribe({
      next: (r) => { this.especialidades = (r.data as any) || []; },
      error: () => { /* ignore */ }
    });
    this.api.proxyGet<any>(this.activeClinicAlias, 'catalog_medicos_get').subscribe({
      next: (r) => { this.medicos = (r.data as any) || []; },
      error: () => { /* ignore */ }
    });
  }

  loadConsultas() {
    // appointments_get
    const cedula = this.session?.cedula;
    this.api.proxyGet<any[]>(this.activeClinicAlias, 'appointments_get', { cedula }).subscribe({
      next: (r) => { this.consultas = (r.data as any[]) || []; },
      error: () => { this.consultas = []; }
    });
  }

  loadInformes() {
    // reports_get
    const cedula = this.session?.cedula;
    this.api.proxyGet<any[]>(this.activeClinicAlias, 'reports_get', { cedula }).subscribe({
      next: (r) => { this.informes = (r.data as any[]) || []; },
      error: () => { this.informes = []; }
    });
  }

  filteredMedicos() {
    if (!this.consultaForm.especialidadId) return this.medicos;
    return this.medicos.filter(m => m.especialidad_id === this.consultaForm.especialidadId);
  }

  submitPreRegistro() {
    if (!this.session) return;
    const telefonoE164 = toE164OrNull(this.profile.telefono || '');
    if (!this.profile.nombres || !this.profile.apellidos || !this.profile.email || !telefonoE164) {
      this.setAlert('error', 'Datos incompletos', 'Complete nombres, apellidos, email y teléfono (formato internacional).');
      return;
    }
    if (!this.profile.edad || this.profile.edad < 1 || this.profile.edad > 149) {
      this.setAlert('error', 'Edad inválida', 'La edad debe estar entre 1 y 149.');
      return;
    }
    if (!this.profile.sexo) {
      this.setAlert('error', 'Sexo inválido', 'Seleccione el sexo.');
      return;
    }

    this.loading = true;
    this.api.proxyPost<any>(this.activeClinicAlias, 'patient_pre_register_post', {
      cedula: this.session.cedula,
      nombres: this.profile.nombres,
      apellidos: this.profile.apellidos,
      email: this.profile.email,
      telefono: telefonoE164,
      edad: this.profile.edad,
      sexo: this.profile.sexo
    }).subscribe({
      next: (r) => {
        if (r.status !== 'success') {
          this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
          this.loading = false;
          return;
        }
        this.sessionSvc.setProfileDraft({ ...this.profile, telefono: telefonoE164 });
        this.sessionSvc.upsertKnownClinic({ alias: this.activeClinicAlias, nombre: this.activeClinicName, status: 'Verificado' });
        this.session = this.sessionSvc.getSession();
        this.setAlert('success', 'Listo', 'Solicitud enviada correctamente.');
        this.loading = false;
        this.refreshContext();
      },
      error: (err) => {
        this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo enviar el pre-registro.'));
        this.loading = false;
      }
    });
  }

  submitConsulta() {
    if (!this.session) return;
    if (this.needsPreRegistro) {
      this.setAlert('info', 'Primero complete sus datos', 'Debe completar el pre-registro antes de solicitar una consulta en esta clínica.');
      return;
    }
    if (!this.consultaForm.especialidadId || !this.consultaForm.medicoId) {
      this.setAlert('error', 'Datos incompletos', 'Seleccione especialidad y médico.');
      return;
    }
    this.loading = true;
    this.api.proxyPost<any>(this.activeClinicAlias, 'appointments_requests_post', {
      cedula: this.session.cedula,
      especialidad_id: this.consultaForm.especialidadId,
      medico_id: this.consultaForm.medicoId
    }).subscribe({
      next: (r) => {
        if (r.status !== 'success') {
          this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
          this.loading = false;
          return;
        }
        this.setAlert('success', 'Solicitud creada', 'La clínica la gestionará para asignar fecha y hora.');
        this.loading = false;
        this.loadConsultas();
      },
      error: (err) => {
        this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo solicitar la consulta.'));
        this.loading = false;
      }
    });
  }

  submitInforme() {
    if (!this.session) return;
    if (this.needsPreRegistro) {
      this.setAlert('info', 'Primero complete sus datos', 'Debe completar el pre-registro antes de solicitar un informe médico en esta clínica.');
      return;
    }
    this.loading = true;
    this.api.proxyPost<any>(this.activeClinicAlias, 'reports_requests_post', {
      cedula: this.session.cedula,
      observacion: this.informeForm.observacion || ''
    }).subscribe({
      next: (r) => {
        if (r.status !== 'success') {
          this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
          this.loading = false;
          return;
        }
        this.setAlert('success', 'Solicitud creada', 'Le avisaremos cuando esté listo.');
        this.loading = false;
        this.loadInformes();
      },
      error: (err) => {
        this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo solicitar el informe.'));
        this.loading = false;
      }
    });
  }

  downloadPdf(report: any) {
    const pacienteId = this.getKnownClinic(this.activeClinicAlias)?.pacienteId;
    const informeId = report?.id;
    if (!pacienteId || !informeId) {
      this.setAlert('error', 'No disponible', 'Este informe no tiene PDF disponible todavía.');
      return;
    }
    this.isDownloadingId = informeId;
    this.api.proxyGetPdf(this.activeClinicAlias, 'report_pdf_get', { paciente_id: pacienteId, informe_id: informeId }).subscribe({
      next: (resp) => {
        const blob = resp.body;
        if (!blob) throw new Error('PDF vacío');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `informe_${informeId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        this.isDownloadingId = null;
      },
      error: (err) => {
        this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo descargar el PDF.'));
        this.isDownloadingId = null;
      }
    });
  }

  viewConsulta(c: any) {
    this.selectedConsulta = c;
  }

  closeConsulta() {
    this.selectedConsulta = null;
  }

  logout() {
    this.sessionSvc.clear();
    this.router.navigate(['/login']);
  }
}


