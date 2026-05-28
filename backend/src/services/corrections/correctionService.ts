/**
 * Correction service for human-reviewed field changes.
 */
import { v4 as uuidv4 } from 'uuid';
import type { ShipmentData } from '../../types';
import { logAudit } from '../audit/auditLogger';

export interface FieldCorrection { field: string; previousValue: unknown; correctedValue: unknown; reason?: string; }
export interface Correction { id: string; shipmentRecordId: string; previousData: ShipmentData; correctedData: ShipmentData; correctionNotes: string | null; failureType: string | null; createdAt: string; }

const correctionsStore: Correction[] = [];

export function applyCorrections(shipmentRecordId: string, previousData: ShipmentData, corrections: FieldCorrection[], notes?: string, failureType?: string): ShipmentData {
  const corrected = JSON.parse(JSON.stringify(previousData)) as ShipmentData;
  for (const c of corrections) applyFieldCorrection(corrected, c);
  const record: Correction = { id: uuidv4(), shipmentRecordId, previousData, correctedData: corrected, correctionNotes: notes ?? null, failureType: failureType ?? null, createdAt: new Date().toISOString() };
  correctionsStore.push(record);
  logAudit('correction_applied', 'human_correction', { correctionId: record.id, shipmentRecordId, fieldCount: corrections.length, fields: corrections.map(c => c.field) });
  return corrected;
}

function applyFieldCorrection(data: ShipmentData, c: FieldCorrection): void {
  const parts = c.field.split('.');
  let current: any = data;
  for (let i = 0; i < parts.length - 1; i++) {
    const arr = parts[i].match(/^(\w+)\[(\d+)\]$/);
    current = arr ? current[arr[1]]?.[parseInt(arr[2])] : current[parts[i]];
    if (current == null) return;
  }
  const last = parts[parts.length - 1];
  if (current && typeof current === 'object') current[last] = c.correctedValue;
}

export function getCorrections(shipmentRecordId: string): Correction[] { return correctionsStore.filter(c => c.shipmentRecordId === shipmentRecordId); }
export function clearCorrections(): void { correctionsStore.length = 0; }
