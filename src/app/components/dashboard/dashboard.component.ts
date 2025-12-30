import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DirectoryApiService, Clinica } from '../../services/directory-api.service';
import { SessionService, PatientSession, KnownClinic } from '../../services/session.service';
import { AlertComponent } from '../../shared/alert.component';
import { getUserFriendlyError } from '../../utils/http-error';
import { toE164OrNull } from '../../utils/phone';
import { firstValueFrom, finalize, timeout } from 'rxjs';

type AlertType = 'success' | 'error' | 'info';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AlertComponent],
  template: `
    <div class="page">
      <div class="topbar">
        <div class="topbar__left">
          <img class="topbar__logo" src="logos/clinica/logo.webp" alt="Logo" />
          <div class="topbar__title">Portal de Autogestión</div>
        </div>
        <div class="topbar__right">
          <select
            class="clinic-select"
            [(ngModel)]="activeClinicAlias"
            name="activeClinicAlias"
            (change)="onClinicChange()"
            [disabled]="loadingClinicas"
          >
            <option *ngIf="loadingClinicas" [ngValue]="''">Cargando clínicas...</option>
            <option *ngIf="!loadingClinicas" [ngValue]="''" [disabled]="true">Seleccione clínica</option>
            <option *ngIf="!loadingClinicas && !clinicas.length" [ngValue]="''" [disabled]="true">Sin clínicas</option>
            <option *ngFor="let c of clinicas" [value]="c.clinica_alias">
              {{ c.nombre_clinica }}
            </option>
          </select>
          <span class="clinicas-count" *ngIf="!loadingClinicas">({{ clinicas.length }})</span>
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

        <div class="row row--single">
          <div class="card">
            <div class="card__title">Identificación</div>
            <div><b>Cédula:</b> {{ session.cedula }}</div>
            <div *ngIf="activePatientName"><b>Paciente:</b> {{ activePatientName }}</div>
            <div class="muted" *ngIf="activeClinicAlias">
              Clínica seleccionada: <b>{{ activeClinicName }}</b> · Estado: <b>{{ activeClinicStatus }}</b>
            </div>
          </div>
        </div>

        <div class="card" *ngIf="!hasClinicSelected">
          <div class="card__title">Seleccione una clínica</div>
          <div class="muted">
            Para continuar (enviar datos y solicitar servicios), primero seleccione la clínica en el dropdown del header.
          </div>
        </div>

        <div class="card" *ngIf="hasClinicSelected && needsPreRegistro">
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

          <button class="btn" type="button" (click)="submitPreRegistro()" [disabled]="loading || !hasClinicSelected">
            {{ loading ? 'Enviando...' : 'Enviar pre-registro' }}
          </button>
        </div>

        <div class="section" *ngIf="hasClinicSelected && activeClinicStatus === 'Verificado'">
          <div class="section__head">
            <div>
              <div class="section__title">Consultas</div>
              <div class="section__sub">Historial y solicitud “por agendar”.</div>
            </div>
          </div>
          <div class="row row--2">
          <div class="card">
            <div class="card__title">Historial de Consultas</div>
            <div class="muted" *ngIf="!consultas.length && !loading">No hay consultas para mostrar.</div>
            <table *ngIf="consultas.length" class="table">
              <thead><tr><th>Clínica</th><th>Médico</th><th>Fecha</th><th>Estado</th><th style="width:120px">Acciones</th></tr></thead>
              <tbody>
                <tr *ngFor="let c of consultas">
                  <td>{{ c.clinica || activeClinicName }}</td>
                  <td>{{ formatMedico(c) }}</td>
                  <td>{{ formatConsultaFecha(c) }}</td>
                  <td>{{ formatEstadoConsulta(c) }}</td>
                  <td>
                    <button class="btn btn--outline" type="button" (click)="viewConsulta(c)">Detalle</button>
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
        </div>

        <div class="section" *ngIf="hasClinicSelected && activeClinicStatus === 'Verificado'">
          <div class="section__head">
            <div>
              <div class="section__title">Informes Médicos</div>
              <div class="section__sub">Puede solicitar y ver PDFs cuando estén listos.</div>
            </div>
          </div>
          <div class="row row--2">
          <div class="card">
            <div class="card__title">Informes Solicitados</div>
            <div class="muted" *ngIf="!informes.length && !loading">No hay informes para mostrar.</div>
            <table *ngIf="informes.length" class="table">
              <thead><tr><th>Fecha</th><th>Estado</th><th style="width:140px">Acciones</th></tr></thead>
              <tbody>
                <tr *ngFor="let r of informes">
                  <td>{{ formatInformeFecha(r) }}</td>
                  <td>{{ r.estado || '-' }}</td>
                  <td>
                    <button class="btn btn--outline" type="button"
                      (click)="downloadPdf(r)"
                      [disabled]="isDownloadingId === r.id">
                      {{ isDownloadingId === r.id ? 'Abriendo...' : 'Ver PDF' }}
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
        </div>

        <div class="card" *ngIf="hasClinicSelected && activeClinicStatus !== 'Verificado'">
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
              <div class="detail-grid">
                <div class="detail" *ngFor="let item of getConsultaDetails(selectedConsulta)">
                  <div class="detail__label">{{ item.label }}</div>
                  <div class="detail__value">{{ item.value }}</div>
                </div>
              </div>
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
    .topbar__logo{width:40px;height:40px;object-fit:contain;background:transparent;mix-blend-mode:multiply}
    .clinic-select{border:1px solid rgba(0,0,0,.16);border-radius:10px;padding:8px 10px;font-size:13px;background:#fff;margin-right:8px;min-width:220px}
    .clinicas-count{color:rgba(0,0,0,.55);font-size:12px;margin-right:10px}
    .container{max-width:1120px;margin:0 auto;padding:18px;display:flex;flex-direction:column;gap:14px}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    .row--2{grid-template-columns:1.2fr .8fr}
    .row--single{grid-template-columns:1fr}
    @media (max-width:980px){.row,.row--2{grid-template-columns:1fr}}
    .section{display:flex;flex-direction:column;gap:10px}
    .section__head{display:flex;align-items:flex-end;justify-content:space-between;padding:2px 2px}
    .section__title{font-weight:950;font-size:13px;letter-spacing:.2px;color:rgba(0,0,0,.72);text-transform:uppercase}
    .section__sub{color:rgba(0,0,0,.55);font-size:12px;margin-top:4px}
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
    .detail-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
    @media (max-width:860px){.detail-grid{grid-template-columns:1fr}}
    .detail{border:1px solid rgba(0,0,0,.08);border-radius:12px;padding:10px 12px;background:rgba(0,0,0,.02)}
    .detail__label{font-size:12px;font-weight:900;color:rgba(0,0,0,.65);margin-bottom:4px}
    .detail__value{font-size:13px;white-space:pre-line;word-break:break-word}
  `]
})
export class DashboardComponent {
  session: PatientSession | null = null;
  clinicas: Clinica[] = [];
  activeClinicAlias = '';
  loading = false;
  loadingClinicas = false;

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

    // Preseleccionar de entrada (aunque aún no hayamos cargado la lista de clínicas)
    // para que el usuario vea a cuál está suscrito.
    const verifiedAlias = this.session.knownClinics.find(k => k.status === 'Verificado')?.alias;
    const favorite = this.sessionSvc.getFavoriteClinicAlias();
    this.activeClinicAlias = verifiedAlias || favorite || '';

    // hydrate profile draft
    this.profile = {
      nombres: this.session.profileDraft?.nombres || '',
      apellidos: this.session.profileDraft?.apellidos || '',
      email: this.session.profileDraft?.email || '',
      telefono: this.session.profileDraft?.telefono || '',
      edad: this.session.profileDraft?.edad ?? 30,
      sexo: this.session.profileDraft?.sexo ?? 'Femenino'
    };

    // Si ya existe en alguna clínica, cargar datos de esa clínica sin esperar interacción del dropdown.
    if (this.activeClinicAlias) {
      this.refreshContext();
    }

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

  get hasClinicSelected(): boolean {
    return !!String(this.activeClinicAlias || '').trim();
  }

  private getKnownClinic(alias: string): KnownClinic | undefined {
    return this.session?.knownClinics.find(k => k.alias === alias);
  }

  get activeClinicStatus(): string {
    return this.getKnownClinic(this.activeClinicAlias)?.status || 'No verificado';
  }

  get activePatientName(): string {
    // Mostrar nombre si ya viene del resolve (aunque aún no hayan completado el pre-registro)
    if (this.profile.nombres || this.profile.apellidos) {
      return `${this.profile.nombres || ''} ${this.profile.apellidos || ''}`.trim();
    }
    return '';
  }

  get needsPreRegistro(): boolean {
    if (!this.hasClinicSelected) return false;
    return this.activeClinicStatus !== 'Verificado';
  }

  loadClinicas() {
    this.loadingClinicas = true;
    this.api.getClinicas().pipe(
      timeout(10000),
      finalize(() => {
        this.loadingClinicas = false;
      })
    ).subscribe({
      next: (resp) => {
        console.log('[dashboard] /api/clinicas resp', resp);
        if (resp.status !== 'success') {
          this.setAlert('error', 'Error', resp.message || 'No se pudieron cargar las clínicas.');
          this.clinicas = [];
          this.activeClinicAlias = '';
          return;
        }
        this.clinicas = resp.data || [];

        // Si por alguna razón el alias seleccionado no existe en la lista, resetear.
        if (this.activeClinicAlias && !this.clinicas.some(c => c.clinica_alias === this.activeClinicAlias)) {
          this.activeClinicAlias = '';
        }

        // Si el paciente existe en una o más clínicas, usar la primera verificada.
        // Si no, dejar vacío para que el paciente seleccione explícitamente.
        const verified = this.session?.knownClinics.find(k => k.status === 'Verificado')?.alias;
        const favorite = this.sessionSvc.getFavoriteClinicAlias();
        // Si ya está verificado, autoseleccionar esa clínica (suscrito).
        // Si no hay verificación, dejar vacío para que el paciente elija explícitamente.
        this.activeClinicAlias = verified || favorite || this.activeClinicAlias || '';

        if (this.activeClinicAlias) {
          this.sessionSvc.setFavoriteClinicAlias(this.activeClinicAlias);
          this.refreshContext();
        }
      },
      error: (err) => {
        const msg = (err as any)?.name === 'TimeoutError'
          ? 'No se pudieron cargar las clínicas (timeout). Verifique el backend /api/clinicas.'
          : getUserFriendlyError(err, 'No se pudieron cargar las clínicas.');
        this.setAlert('error', 'Error', msg);
        this.clinicas = [];
        this.activeClinicAlias = '';
      }
    });
  }

  onClinicChange() {
    if (!this.activeClinicAlias) return;
    this.sessionSvc.setFavoriteClinicAlias(this.activeClinicAlias);
    this.refreshContext();
  }

  private pad2(n: number): string {
    return String(n).padStart(2, '0');
  }

  private formatDateOnly(fechaIso?: string): string {
    if (!fechaIso) return '-';
    try {
      const d = new Date(fechaIso);
      const dd = this.pad2(d.getDate());
      const mm = this.pad2(d.getMonth() + 1);
      const yyyy = d.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    } catch {
      return '-';
    }
  }

  private formatDateTime(fechaIso?: string, hora?: string): string {
    if (!fechaIso) return '-';
    try {
      const d = new Date(fechaIso);
      const dd = this.pad2(d.getDate());
      const mm = this.pad2(d.getMonth() + 1);
      const yyyy = d.getFullYear();

      if (hora && typeof hora === 'string' && hora.includes(':')) {
        const [hStr, mStr] = hora.split(':');
        const hh = this.pad2(Number(hStr) || 0);
        const mi = this.pad2(Number(mStr) || 0);
        return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
      }

      const hh = this.pad2(d.getHours());
      const mi = this.pad2(d.getMinutes());
      return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
    } catch {
      return '-';
    }
  }

  formatMedico(c: any): string {
    const m = c?.medico;
    if (typeof m === 'string') return m;
    if (m && typeof m === 'object') {
      const nombres = m.nombres || m.nombre || '';
      const apellidos = m.apellidos || '';
      const full = `${nombres} ${apellidos}`.trim();
      return full || '-';
    }
    // algunos backends devuelven medico_nombre
    return (c?.medico_nombre || c?.doctor || '-');
  }

  formatConsultaFecha(c: any): string {
    const fecha = c?.fecha_pautada || c?.fecha || c?.created_at || '';
    const hora = c?.hora_pautada || c?.hora || '';
    return this.formatDateTime(fecha, hora);
  }

  formatEstadoConsulta(c: any): string {
    return String(c?.estado_consulta || c?.estado || c?.status || '-');
  }

  formatInformeFecha(r: any): string {
    // Backends pueden enviar distintos campos
    const fecha =
      r?.fecha_informe ||
      r?.fecha_emision ||
      r?.fecha ||
      r?.created_at ||
      r?.fecha_creacion ||
      r?.fecha_solicitud;
    return this.formatDateOnly(fecha);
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
    if (!this.activeClinicAlias) {
      this.especialidades = [];
      this.medicos = [];
      return;
    }
    // capability keys expected in directory.clinicas_config:
    // catalog_especialidades_get, catalog_medicos_get
    this.api.proxyGet<any>(this.activeClinicAlias, 'catalog_especialidades_get').subscribe({
      next: (r) => {
        const raw = (r as any)?.data ?? [];
        const list = Array.isArray(raw) ? raw : [];
        this.especialidades = list
          .map((e: any) => ({
            id: Number(e?.id),
            nombre: String(e?.nombre || e?.nombre_especialidad || e?.especialidad_nombre || '').trim()
          }))
          .filter((e: any) => !!e.id && !!e.nombre);
      },
      error: () => { /* ignore */ }
    });
    this.api.proxyGet<any>(this.activeClinicAlias, 'catalog_medicos_get').subscribe({
      next: (r) => {
        const raw = (r as any)?.data ?? [];
        const list = Array.isArray(raw) ? raw : [];
        this.medicos = list
          .map((m: any) => {
            const nombres = String(m?.nombres || '').trim();
            const apellidos = String(m?.apellidos || '').trim();
            const nombre = (String(m?.nombre || '').trim() || `${nombres} ${apellidos}`.trim());
            return {
              id: Number(m?.id),
              nombre,
              especialidad_id: (m?.especialidad_id !== undefined && m?.especialidad_id !== null)
                ? Number(m.especialidad_id)
                : undefined
            };
          })
          .filter((m: any) => !!m.id && !!m.nombre);
      },
      error: () => { /* ignore */ }
    });
  }

  loadConsultas() {
    // appointments_get (requires paciente_id)
    const pacienteId = this.getKnownClinic(this.activeClinicAlias)?.pacienteId;
    if (!pacienteId) {
      this.consultas = [];
      return;
    }
    this.api.proxyGet<any>(this.activeClinicAlias, 'appointments_get', { paciente_id: pacienteId }).subscribe({
      next: (r) => {
        const data = (r as any)?.data ?? (r as any);
        this.consultas = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
      },
      error: () => { this.consultas = []; }
    });
  }

  loadInformes() {
    // reports_get (requires paciente_id)
    const pacienteId = this.getKnownClinic(this.activeClinicAlias)?.pacienteId;
    if (!pacienteId) {
      this.informes = [];
      return;
    }
    this.api.proxyGet<any>(this.activeClinicAlias, 'reports_get', { paciente_id: pacienteId }).subscribe({
      next: (r) => {
        const data = (r as any)?.data ?? (r as any);
        this.informes = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
      },
      error: () => { this.informes = []; }
    });
  }

  filteredMedicos() {
    if (!this.consultaForm.especialidadId) return this.medicos;
    return this.medicos.filter(m => m.especialidad_id === this.consultaForm.especialidadId);
  }

  submitPreRegistro() {
    void this.ensureVerified({ showSuccessAlert: true });
  }

  async submitConsulta() {
    if (!this.session) return;
    if (!this.hasClinicSelected) {
      this.setAlert('info', 'Seleccione una clínica', 'Seleccione la clínica para poder solicitar una consulta.');
      return;
    }
    if (this.needsPreRegistro) {
      const ok = await this.ensureVerified({ showSuccessAlert: false });
      if (!ok) return;
    }
    if (!this.consultaForm.especialidadId || !this.consultaForm.medicoId) {
      this.setAlert('error', 'Datos incompletos', 'Seleccione especialidad y médico.');
      return;
    }
    this.loading = true;
    try {
      const r = await firstValueFrom(this.api.proxyPost<any>(this.activeClinicAlias, 'appointment_request_post', {
        cedula: this.session.cedula,
        especialidad_id: this.consultaForm.especialidadId,
        medico_id: this.consultaForm.medicoId
      }));
      if (r.status !== 'success') {
        this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
        return;
      }
      this.setAlert('success', 'Solicitud creada', 'La clínica la gestionará para asignar fecha y hora.');
      this.loadConsultas();
    } catch (err) {
      this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo solicitar la consulta.'));
    } finally {
      this.loading = false;
    }
  }

  async submitInforme() {
    if (!this.session) return;
    if (!this.hasClinicSelected) {
      this.setAlert('info', 'Seleccione una clínica', 'Seleccione la clínica para poder solicitar un informe médico.');
      return;
    }
    if (this.needsPreRegistro) {
      const ok = await this.ensureVerified({ showSuccessAlert: false });
      if (!ok) return;
    }
    this.loading = true;
    try {
      const r = await firstValueFrom(this.api.proxyPost<any>(this.activeClinicAlias, 'report_request_post', {
        cedula: this.session.cedula,
        observacion: this.informeForm.observacion || ''
      }));
      if (r.status !== 'success') {
        this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
        return;
      }
      this.setAlert('success', 'Solicitud creada', 'Le avisaremos cuando esté listo.');
      this.loadInformes();
    } catch (err) {
      this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo solicitar el informe.'));
    } finally {
      this.loading = false;
    }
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
        // Abrir en una pestaña nueva (comportamiento tipo "ver PDF")
        const win = window.open(url, '_blank', 'noopener');
        if (!win) {
          // fallback si el navegador bloquea popups: descargar
          const a = document.createElement('a');
          a.href = url;
          a.download = `informe_${informeId}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        // liberar luego de un rato para que el navegador alcance a cargar
        setTimeout(() => URL.revokeObjectURL(url), 15000);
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

  private normalizeValue(v: any): string {
    if (v === undefined || v === null) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return JSON.stringify(v);
  }

  private pick(obj: any, keys: string[]): string {
    for (const k of keys) {
      const val = this.normalizeValue(obj?.[k]);
      if (val) return val;
    }
    return '';
  }

  getConsultaDetails(c: any): Array<{ label: string; value: string }> {
    const items: Array<{ label: string; value: string }> = [];
    if (!c) return items;

    const add = (label: string, value: string) => {
      const v = (value || '').trim();
      if (!v) return;
      items.push({ label, value: v });
    };

    add('ID', this.pick(c, ['id', 'consulta_id']));
    add('Clínica', this.pick(c, ['clinica', 'clinica_nombre', 'nombre_clinica']) || this.activeClinicName);
    add('Estado', this.pick(c, ['estado', 'status']));
    add('Fecha', this.pick(c, ['fecha', 'fecha_pautada', 'created_at']));
    add('Hora', this.pick(c, ['hora', 'hora_pautada']));
    // Especialidad puede venir como objeto { id, nombre }
    const espObj = c?.especialidad;
    const espNombre = (espObj && typeof espObj === 'object') ? this.normalizeValue(espObj?.nombre) : '';
    add('Especialidad', espNombre || this.pick(c, ['especialidad_nombre', 'especialidad']));

    // Médico puede venir como objeto { nombres, apellidos }
    const medObj = c?.medico;
    const medNombre = (medObj && typeof medObj === 'object')
      ? `${this.normalizeValue(medObj?.nombres)} ${this.normalizeValue(medObj?.apellidos)}`.trim()
      : '';
    add('Médico', medNombre || this.pick(c, ['medico_nombre', 'medico']));
    add('Motivo', this.pick(c, ['motivo', 'motivo_consulta']));
    add('Observaciones', this.pick(c, ['observaciones', 'observacion', 'nota']));

    // fallback: show raw json if we couldn't extract anything useful
    if (items.length <= 2) {
      add('Detalle', JSON.stringify(c, null, 2));
    }
    return items;
  }

  private validateProfileForPreRegistro(): { ok: boolean; telefonoE164?: string } {
    const telefonoE164 = toE164OrNull(this.profile.telefono || '');
    if (!this.profile.nombres || !this.profile.apellidos || !this.profile.email || !telefonoE164) {
      this.setAlert('error', 'Datos incompletos', 'Complete nombres, apellidos, email y teléfono (formato internacional).');
      return { ok: false };
    }
    if (!this.profile.edad || this.profile.edad < 1 || this.profile.edad > 149) {
      this.setAlert('error', 'Edad inválida', 'La edad debe estar entre 1 y 149.');
      return { ok: false };
    }
    if (!this.profile.sexo) {
      this.setAlert('error', 'Sexo inválido', 'Seleccione el sexo.');
      return { ok: false };
    }
    return { ok: true, telefonoE164 };
  }

  /**
   * If patient is not verified for the active clinic and profile is complete,
   * performs pre-registro automatically and then continues with the requested action.
   */
  private async ensureVerified(opts: { showSuccessAlert: boolean }): Promise<boolean> {
    if (!this.session) return false;
    if (!this.hasClinicSelected) {
      this.setAlert('info', 'Seleccione una clínica', 'Seleccione la clínica a la que enviará sus datos.');
      return false;
    }
    if (this.activeClinicStatus === 'Verificado') return true;

    const { ok, telefonoE164 } = this.validateProfileForPreRegistro();
    if (!ok || !telefonoE164) return false;

    this.loading = true;
    try {
      const r = await firstValueFrom(this.api.proxyPost<any>(this.activeClinicAlias, 'patient_preregister_post', {
        cedula: this.session.cedula,
        nombres: this.profile.nombres,
        apellidos: this.profile.apellidos,
        email: this.profile.email,
        telefono: telefonoE164,
        edad: this.profile.edad,
        sexo: this.profile.sexo
      }));
      if (r.status !== 'success') {
        this.setAlert('error', 'No fue posible', r.message || 'Intente nuevamente.');
        return false;
      }

      // Persist draft locally
      this.sessionSvc.setProfileDraft({ ...this.profile, telefono: telefonoE164 });

      const pacienteId =
        (r as any)?.data?.paciente_id ??
        (r as any)?.data?.paciente?.id ??
        (r as any)?.data?.patients?.[0]?.id ??
        (r as any)?.data?.id;
      this.sessionSvc.upsertKnownClinic({
        alias: this.activeClinicAlias,
        nombre: this.activeClinicName,
        status: 'Verificado',
        pacienteId: typeof pacienteId === 'number' ? pacienteId : undefined
      });
      this.session = this.sessionSvc.getSession();

      if (opts.showSuccessAlert) {
        this.setAlert('success', 'Listo', 'Pre-registro enviado correctamente.');
      }
      this.refreshContext();
      return true;
    } catch (err) {
      this.setAlert('error', 'Error', getUserFriendlyError(err, 'No se pudo enviar el pre-registro.'));
      return false;
    } finally {
      this.loading = false;
    }
  }

  logout() {
    this.sessionSvc.clear();
    this.router.navigate(['/login']);
  }
}


