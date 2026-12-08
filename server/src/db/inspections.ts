import {gradeInspection} from '../lib/grade.js';
import {getSupabaseAdmin} from '../lib/supabase.js';
import {summarize} from './checklist.js';
import type {
  ChecklistAnswer,
  Inspection,
  InspectionRow,
  InspectionSummary,
  Severity,
  TicketStatus,
} from './types.js';

const inspectionColumns =
  'inspection_id, started_at, store_id, inspector_id, completed_at';

function toInspection(row: InspectionRow): Inspection {
  return {
    id: row.inspection_id,
    startedAt: row.started_at,
    storeId: row.store_id,
    inspectorId: row.inspector_id,
    completedAt: row.completed_at,
  };
}

/** Saves a new inspection; the database sets the start time. */
export async function createInspection(
  storeId: number,
  inspectorId: string,
): Promise<Inspection> {
  const {data, error} = await getSupabaseAdmin()
    .from('inspection')
    .insert({store_id: storeId, inspector_id: inspectorId})
    .select(inspectionColumns)
    .single<InspectionRow>();
  if (error) throw error;
  return toInspection(data);
}

/** One inspection, or null if it doesn't exist. */
export async function getInspection(id: number): Promise<Inspection | null> {
  const {data, error} = await getSupabaseAdmin()
    .from('inspection')
    .select(inspectionColumns)
    .eq('inspection_id', id)
    .maybeSingle<InspectionRow>();
  if (error) throw error;
  return data && toInspection(data);
}

/**
 * Sets an inspection's completion time to now. Null if it was already
 * completed, so the first time is kept.
 */
export async function completeInspection(
  id: number,
): Promise<Inspection | null> {
  const {data, error} = await getSupabaseAdmin()
    .from('inspection')
    .update({completed_at: new Date().toISOString()})
    .eq('inspection_id', id)
    .is('completed_at', null)
    .select(inspectionColumns)
    .maybeSingle<InspectionRow>();
  if (error) throw error;
  return data && toInspection(data);
}

interface InspectionSummaryRow {
  inspection_id: number;
  started_at: string;
  inspector: {first_name: string; last_name: string};
  ticket: {severity: Severity; status: TicketStatus}[];
  completed_at: string | null;
  checklist_answer: {answer: ChecklistAnswer}[];
}

/**
 * A store's inspections, newest first, each with its number of findings and
 * its grade (AC 24.6).
 */
export async function listInspectionsForStore(
  storeId: number,
): Promise<InspectionSummary[]> {
  const {data, error} = await getSupabaseAdmin()
    .from('inspection')
    .select(
      'inspection_id, started_at, inspector:app_user(first_name, last_name), ticket(severity, status), completed_at, checklist_answer(answer)',
    )
    .eq('store_id', storeId)
    .order('started_at', {ascending: false})
    .order('inspection_id', {ascending: false})
    .overrideTypes<InspectionSummaryRow[], {merge: false}>();
  if (error) throw error;
  return data.map((row) => {
    // Withdrawn findings are neither counted nor graded (AC 30.3).
    const findings = row.ticket.filter(
      (ticket) => ticket.status !== 'withdrawn',
    );
    return {
      id: row.inspection_id,
      startedAt: row.started_at,
      inspector: {
        firstName: row.inspector.first_name,
        lastName: row.inspector.last_name,
      },
      findingCount: findings.length,
      completedAt: row.completed_at,
      grade: gradeInspection({
        completed: row.completed_at !== null,
        summary: summarize(row.checklist_answer),
        findings,
      }),
    };
  });
}
