/**
 * Audit logging service that writes through the unified storage adapter.
 */
import { v4 as uuidv4 } from 'uuid';
import type { AuditLog } from '../../types';
import { dbStorage } from '../../db/storageAdapter';

/**
 * Logs an audit event through the storage adapter.
 * Runs asynchronously in the background to preserve synchronous signature compatibility.
 */
export function logAudit(
  action: string,
  entityType: string,
  metadataOrId?: Record<string, unknown> | string,
  metadata?: Record<string, unknown>
): string {
  let entityId: string;
  let meta: Record<string, unknown>;

  if (typeof metadataOrId === 'string') {
    entityId = metadataOrId;
    meta = metadata ?? {};
  } else {
    meta = metadataOrId ?? {};
    entityId = String(meta.entity_id ?? metadata?.entity_id ?? metadata?.documentId ?? metadata?.shipmentId ?? 'unknown');
  }

  const id = uuidv4();

  // Save to unified storage adapter asynchronously
  dbStorage.createAuditLog({
    id,
    entity_type: entityType,
    entity_id: entityId,
    action,
    metadata: meta
  }).catch(err => {
    console.error(`[AUDIT ERROR] Failed to write audit log: ${err.message}`);
  });

  if (process.env.NODE_ENV !== 'production') {
    console.log(`[AUDIT] ${action} on ${entityType}:${entityId}`);
  }

  return id;
}

/**
 * Queries audit logs from the storage adapter.
 */
export async function queryAudit(
  query: { entityType?: string; entityId?: string; action?: string; limit?: number; offset?: number } = {}
): Promise<AuditLog[]> {
  return dbStorage.listAuditLogs(query);
}

/**
 * Clears the audit logs (only applicable/works in local memory storage mode).
 */
export async function clearAuditLog(): Promise<void> {
  if (dbStorage.clearAll) {
    await dbStorage.clearAll();
  }
}
