import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NgIf } from '@angular/common';

export type AlertType = 'success' | 'error' | 'info';

@Component({
  selector: 'app-alert',
  standalone: true,
  imports: [NgIf],
  template: `
    <div *ngIf="message" class="alert" [attr.data-type]="type">
      <div class="alert__content">
        <div class="alert__title" *ngIf="title">{{ title }}</div>
        <div class="alert__msg">{{ message }}</div>
      </div>
      <button type="button" class="alert__close" (click)="close.emit()">×</button>
    </div>
  `,
  styles: [`
    .alert{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;border-radius:12px;padding:12px 12px;border:1px solid rgba(0,0,0,.08);background:#fff}
    .alert[data-type="success"]{border-color:rgba(34,197,94,.35);background:rgba(34,197,94,.08)}
    .alert[data-type="error"]{border-color:rgba(239,68,68,.35);background:rgba(239,68,68,.08)}
    .alert[data-type="info"]{border-color:rgba(59,130,246,.30);background:rgba(59,130,246,.08)}
    .alert__title{font-weight:700;margin-bottom:2px}
    .alert__msg{white-space:pre-line}
    .alert__close{border:0;background:transparent;font-size:18px;line-height:18px;padding:2px 6px;cursor:pointer;opacity:.7}
    .alert__close:hover{opacity:1}
  `]
})
export class AlertComponent {
  @Input() type: AlertType = 'info';
  @Input() title = '';
  @Input() message = '';
  @Output() close = new EventEmitter<void>();
}


