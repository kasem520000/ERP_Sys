/**
 * PHASE-062 (W-216 — T-08, D-08): THE RECORD REGISTRY — the seam's own
 * map from the ux record plane's POLYMORPHIC record keys to each entity's
 * own seams. THE RECORD-READ LAW (the phase doc's own letter): the
 * timeline/comments/attachment reads follow THE RECORD'S OWN view
 * permission — enforced here at the seam (a generic polymorphic surface
 * never gets its own blanket permission key; the record's gate IS the
 * gate). The audit axis maps to the ACTUAL entityType strings the writing
 * modules use (partner/item/sales_invoice — singular snake_case, the
 * delivered registers' own vocabulary); the attachment axis maps to the
 * file_objects owner types the 0009→0035 CHECK constraint family
 * delivered (PARTNER/ITEM — the invoice has NO owner type and the
 * attachments act honestly declines it: no migration this phase, the
 * nine slots are closed).
 */

export interface RecordTypeDefinition {
  /** The record's own view permission — the read gate at the seam. */
  readonly viewPermission: string;
  /** The audit_events.entity_type the writing modules use. */
  readonly auditEntityType: string;
  /** The file_objects owner type (absent when the entity has no
   * delivered owner type — the attachments act declines honestly). */
  readonly attachmentOwnerType?: string;
  /** The web card path (the mention notification's action URL). */
  readonly cardPath: (locale: string, recordId: string) => string;
}

export const RECORD_TYPES: Readonly<Record<string, RecordTypeDefinition>> = {
  partner: {
    viewPermission: "partners.view",
    auditEntityType: "partner",
    attachmentOwnerType: "PARTNER",
    cardPath: (locale, id) => `/${locale}/partners/${id}`,
  },
  item: {
    viewPermission: "items.view",
    auditEntityType: "item",
    attachmentOwnerType: "ITEM",
    cardPath: (locale, id) => `/${locale}/inventory/items/${id}`,
  },
  sales_invoice: {
    viewPermission: "sales.invoices.view",
    auditEntityType: "sales_invoice",
    cardPath: (locale, id) => `/${locale}/sales/invoices/${id}`,
  },
};

export function findRecordType(recordType: string): RecordTypeDefinition | undefined {
  return RECORD_TYPES[recordType];
}
