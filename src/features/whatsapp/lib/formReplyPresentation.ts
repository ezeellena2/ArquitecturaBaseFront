import type { FormReply, FormReplyValue } from '../api/formReplies';
import type { FormReplyDisplayRow, FormReplyDisplayValue } from './formReplyValue';

// Unavailable is a presentation fallback for an invalid projection, never a server processing state. W3: the second response of a send
// (`Rejected`) brings the number of the one that was kept (`savedNumber`).
export type FormReplyPresentation = { readonly fileCount?:number; readonly receivedAtUtc?:string } & (
  | { readonly state: 'Pending' | 'Downloading' | 'RetryingFiles' | 'Rejected' | 'Unrecognized' | 'Unavailable'; readonly name: string | null; readonly rejectionCode?: string | null; readonly rejectedQuestion?: string | null; readonly savedNumber?: string }
  | { readonly state: 'Completed'; readonly name: string; readonly recordNumber: string; readonly recordId?:string; readonly amendment?: 'Replaced' | 'Voided';
      /** CC8-A: «Cargada conversando», its approval and «Ver respuesta», which opens the form's response. */
      readonly conversational?: { readonly definitionId: string; readonly versionNumber: number; readonly approval?: 'PendingApproval' | 'Approved' | 'Rejected' };
      readonly values: readonly FormReplyDisplayRow[] | null; readonly valuesRevoked?: boolean; readonly messageRemoved?: boolean });

function answer(row: FormReplyValue): FormReplyDisplayValue {
  if(row.type==="photo"||row.type==="document")return {type:row.type,value:row.value};
  if (row.type === 'boolean') return { type: 'boolean', value: row.value };
  if (row.type === 'multiChoice') return { type: 'multiChoice', value: row.value?.map(choice => ({ label: choice.label, catalogName: choice.catalogName, detail: choice.detail })) ?? null };
  if (row.type === 'choice') return { type: 'choice', value: row.value?.label ?? null, catalogName:row.value?.catalogName, detail:row.value?.detail };
  if (row.type === 'group') return { type: 'group', value: row.value.map(item => item.values.map(answer)) };
  if (row.type === 'location') return { type: 'location', value: row.value ? { latitude: row.value.latitude, longitude: row.value.longitude } : null };
  return { type: row.type, value: row.value };
}
export function toFormReplyPresentation(reply: FormReply | null): FormReplyPresentation | null {
  if (reply === null) return null;
  const metadata={...(reply.fileCount===undefined?{}:{fileCount:reply.fileCount}),...(reply.receivedAtUtc===undefined?{}:{receivedAtUtc:reply.receivedAtUtc})};
  if (reply.state !== 'Completed') return reply.state==='Rejected' ? { ...metadata,state:reply.state,name:reply.name,rejectionCode:reply.rejectionCode,rejectedQuestion:reply.rejectedQuestion,...(reply.savedNumber===undefined?{}:{savedNumber:reply.savedNumber}) } : {...metadata,state:reply.state,name:reply.name};
  return { ...metadata,state: 'Completed', name: reply.name, recordNumber: reply.number, recordId:reply.recordId, ...(reply.amendment ? { amendment: reply.amendment } : {}),
    ...(reply.conversational ? { conversational: { definitionId: reply.definitionId, versionNumber: reply.versionNumber, ...(reply.approval ? { approval: reply.approval } : {}) } } : {}),
    values: reply.values?.map(row => ({ id: row.fieldId, label: row.label, answer: answer(row) })) ?? null };
}
