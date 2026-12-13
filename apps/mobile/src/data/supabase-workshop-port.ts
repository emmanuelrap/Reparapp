import type { SupabaseClient } from '@supabase/supabase-js';
import type { WorkshopReadPort } from './workshop-read';
import {withRequestDeadline} from './request-deadline';

export function createWorkshopReadPort(client: SupabaseClient): WorkshopReadPort & Required<Pick<WorkshopReadPort,'rpc'>> {
  return { async rpc(name, request, signal) {
    return withRequestDeadline(abortSignal=>client.rpc(name,{p_request:request}).abortSignal(abortSignal),signal);
  }, async read(table, input, signal) {
    let query = client.from(table).select(input.select);
    for (const [column, value] of Object.entries(input.equals ?? {})) query = query.eq(column, value);
    for (const column of input.isNull ?? []) query = query.is(column, null);
    if (input.search?.term) query = query.or(searchFilter(input.search.columns, input.search.term));
    for (const order of input.order ?? []) query = query.order(order.column, { ascending: order.ascending, ...(order.nullsFirst === undefined ? {} : { nullsFirst: order.nullsFirst }) });
    if (input.after) query = query.or(`created_at.lt.${input.after.created_at},and(created_at.eq.${input.after.created_at},id.lt.${input.after.id})`);
    if (input.limit) query = query.limit(input.limit);
    return withRequestDeadline(abortSignal=>query.abortSignal(abortSignal),signal);
  } };
}

// Quoted PostgREST values: punctuation stays data; LIKE wildcards are literal.
export function searchFilter(columns: string[], term: string): string {
  if (columns.some(column => !['name', 'phone', 'description', 'plate'].includes(column))) throw new Error('Invalid search column');
  const pattern = '%' + term.replace(/[\\%_]/g, character => '\\' + character) + '%';
  const quoted = '"' + pattern.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  return columns.map(column => column + '.ilike.' + quoted).join(',');
}
