import type {AttentionRequest} from '../data/attention';
export function attentionConfirmation(r:AttentionRequest){
 const job=r.job_id.slice(-6);
 if(r.action==='create')return `Recordatorio guardado para el ${r.scheduled_on} · Trabajo ${job}.`;
 return r.action==='done'?`Aviso marcado como atendido · Trabajo ${job}.`:`Aviso pospuesto al ${r.scheduled_on} · Trabajo ${job}.`;
}
// Do not reclaim focus if the person already continued to another live control.
export function focusAttentionFeedback(target:HTMLElement|null,origin:Element|null,document:Pick<Document,'activeElement'|'body'>){
 const active=document.activeElement;
 if(!target?.isConnected||!target.getClientRects().length)return false;
 if(active&&active!==document.body&&active!==origin&&active.isConnected)return false;
 target.focus();return true;
}
