import { createHash, randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { withTenant } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { RateLimitedError } from "../../identity/api/identity";
import { SupportService } from "../../platform_ops/application/support-service";
import * as partnersStore from "../../partners/infrastructure/partners.store";
import { ArQueriesService } from "./ar-queries";
import * as portalStore from "../infrastructure/portal.store";
import * as salesStore from "../infrastructure/sales.store";
import { SalesInvoiceNotFoundError } from "../domain/sales-errors";
import {
  PortalAccountInvalidError,
  PortalAccountNotFoundError,
  PortalAccountStateError,
  PortalDisputeInvalidError,
  PortalLoginInvalidError,
  PortalSessionInvalidError,
} from "../domain/portal-errors";
import {
  portalSessionSecret,
  signPortalSession,
  verifyPortalSession,
} from "../domain/portal-session";

/**
 * Customer-portal service (PHASE-060 W-186 — T-13; the master plan's D-14
 * + D-01 shapes — S-20, the deferred customer portal): the
 * contact-scoped login plane over the 0205 §1 register + the
 * statement/invoice/payment-link views + the dispute arm — every view
 * reads the EXISTING surfaces (the AR statement through ArQueriesService,
 * the invoices through the sales store, the payment links through the
 * sales-owned read-only probe — rendered, never generated), scoped to the
 * account's OWN partner by construction.
 *
 * THE ISOLATION LAW (D-14): the portal session is a SCOPED token plane —
 * NEVER a staff session, NEVER identity-inheritance. The login is the ONE
 * public pre-session route (the definer probe); every later view resolves
 * the Bearer session through the 0211 per-request re-read (the suspended
 * floor) and opens the tenant scope ONLY for the account's own partner.
 * The staff route table is unreachable from the portal plane (the token
 * never verifies as a staff session or a device JWT — its own HMAC
 * domain).
 *
 * THE CREDENTIAL (the P-05 sealed pattern): "{salt}.{secret}" — minted at
 * invite (or rotation), stored ONLY as sha256(salt + "." + secret) + the
 * salt mirror, shown ONCE. The login hashes FIRST and probes BY the hash
 * (the UNIQUE index — one read per session; the 0058 class).
 */

const SALT_RE = /^[0-9a-f]{32}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{32,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mint a fresh credential: the 16-byte salt (hex-32) + the 32-byte secret. */
function mintCredential(): { tokenSalt: string; tokenSecret: string; tokenHash: string } {
  const tokenSalt = randomBytes(16).toString("hex");
  const tokenSecret = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(`${tokenSalt}.${tokenSecret}`).digest("hex");
  return { tokenSalt, tokenSecret, tokenHash };
}

/** Hash a presented "{salt}.{secret}" credential — the probe's input. */
function hashPresentedCredential(presented: string): string | null {
  const separator = presented.indexOf(".");
  if (separator === -1) {
    return null;
  }
  const salt = presented.slice(0, separator);
  const secret = presented.slice(separator + 1);
  if (!SALT_RE.test(salt) || !SECRET_RE.test(secret)) {
    return null;
  }
  return createHash("sha256").update(`${salt}.${secret}`).digest("hex");
}

/** The resolved portal session (the scoped plane's whole identity tuple). */
export interface PortalSession {
  tenantId: string;
  accountId: string;
  partnerId: string;
  contactId: string | null;
  displayName: string;
  email: string | null;
  locale: "ar" | "en";
}

/** The dispute limiter (D-14: 5/hour PER ACCOUNT — the identity plane's own RateLimiter). */
const DISPUTE_LIMIT_ATTEMPTS = 5;
const DISPUTE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const disputeWindows = new Map<string, number[]>();

function consumeDisputeBudget(accountId: string, now: number): boolean {
  const attempts = disputeWindows.get(accountId) ?? [];
  const live = attempts.filter((at) => now - at < DISPUTE_LIMIT_WINDOW_MS);
  if (live.length >= DISPUTE_LIMIT_ATTEMPTS) {
    disputeWindows.set(accountId, live);
    return false;
  }
  live.push(now);
  disputeWindows.set(accountId, live);
  return true;
}

@Injectable()
export class PortalService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ArQueriesService) private readonly arQueries: ArQueriesService,
    @Inject(SupportService) private readonly support: SupportService,
  ) {}

  // -- the admin console (session-plane, portal.customer_accounts) --------

  /** THE INVITE: mint the show-once credential + land the INVITED row. */
  async invite(input: {
    partnerId: string;
    contactId: string | null;
    displayName: string;
    email: string | null;
    locale: "ar" | "en";
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<{ account: portalStore.PortalAccountRow; credential: string }> {
    const name = input.displayName.trim();
    if (name.length < 1 || name.length > 200) {
      throw new PortalAccountInvalidError("display_name must be 1..200 characters");
    }
    if (input.email !== null && !EMAIL_RE.test(input.email)) {
      throw new PortalAccountInvalidError("email must be a valid address when present");
    }
    const partner = await partnersStore.findPartnerById(input.partnerId);
    if (partner === undefined || partner.kind === "SUPPLIER") {
      throw new PortalAccountInvalidError(
        `partner ${input.partnerId} is not a customer in this tenant`,
      );
    }
    if (input.contactId !== null) {
      const contactPartnerId = await portalStore.findContactPartnerId(input.contactId);
      if (contactPartnerId === undefined || contactPartnerId !== input.partnerId) {
        throw new PortalAccountInvalidError(
          `contact ${input.contactId} does not belong to partner ${input.partnerId}`,
        );
      }
    }
    if (input.email !== null) {
      const existing = await portalStore.findAccountByPartnerEmail(input.partnerId, input.email);
      if (existing !== undefined) {
        throw new PortalAccountInvalidError(
          "an account already exists for this partner and email",
        );
      }
    }
    const credential = mintCredential();
    const account = await portalStore.insertAccount({
      partnerId: input.partnerId,
      contactId: input.contactId,
      displayName: name,
      email: input.email,
      tokenHash: credential.tokenHash,
      tokenSalt: credential.tokenSalt,
      locale: input.locale,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "sales.portal_account.invited",
      entityType: "portal_account",
      entityId: account.id,
      actorId: input.actorId ?? undefined,
      after: { partnerId: account.partnerId, contactId: account.contactId, email: account.email },
    });
    // THE SHOW-ONCE LAW: the credential returns here and NEVER again —
    // only its sha256+salt mirror persists on the row.
    return { account, credential: `${credential.tokenSalt}.${credential.tokenSecret}` };
  }

  async list(filter: { partnerId?: string; limit: number }): Promise<portalStore.PortalAccountRow[]> {
    return portalStore.listAccounts(filter);
  }

  async find(id: string): Promise<portalStore.PortalAccountRow> {
    const row = await portalStore.findAccountById(id);
    if (row === undefined) {
      throw new PortalAccountNotFoundError(id);
    }
    return row;
  }

  /** THE LADDER (D-14): INVITED → ACTIVE → SUSPENDED + the documented
   * re-activation; no path ever re-enters INVITED. */
  async setStatus(input: {
    id: string;
    status: portalStore.PortalAccountStatus;
    actorId: string | null;
  }): Promise<portalStore.PortalAccountRow> {
    const account = await this.find(input.id);
    const allowed: Record<portalStore.PortalAccountStatus, readonly portalStore.PortalAccountStatus[]> = {
      INVITED: ["SUSPENDED"],
      ACTIVE: ["SUSPENDED"],
      SUSPENDED: ["ACTIVE"],
    };
    if (!allowed[account.status].includes(input.status)) {
      throw new PortalAccountStateError(
        `a ${account.status} account cannot move to ${input.status} (the ladder: INVITED → ACTIVE → SUSPENDED, re-activation SUSPENDED → ACTIVE; the invite is minted ONCE — a fresh credential is a rotation)`,
      );
    }
    const row = await portalStore.updateAccountStatus(input.id, input.status);
    await this.audit.record({
      action: "sales.portal_account.status_changed",
      entityType: "portal_account",
      entityId: input.id,
      actorId: input.actorId ?? undefined,
      after: { from: account.status, to: input.status },
    });
    return row!;
  }

  async setLocale(input: {
    id: string;
    locale: "ar" | "en";
    actorId: string | null;
  }): Promise<portalStore.PortalAccountRow> {
    await this.find(input.id);
    const row = await portalStore.updateAccountLocale(input.id, input.locale);
    await this.audit.record({
      action: "sales.portal_account.locale_changed",
      entityType: "portal_account",
      entityId: input.id,
      actorId: input.actorId ?? undefined,
      after: { locale: input.locale },
    });
    return row!;
  }

  /** THE ROTATION (a fresh show-once credential — never a status move). */
  async rotateToken(input: {
    id: string;
    actorId: string | null;
  }): Promise<{ account: portalStore.PortalAccountRow; credential: string }> {
    const account = await this.find(input.id);
    if (account.status === "SUSPENDED") {
      throw new PortalAccountStateError(
        "a suspended account's credential does not rotate — re-activate first (the suspended plane refuses logins regardless of the credential)",
      );
    }
    const credential = mintCredential();
    const row = await portalStore.rotateAccountToken({
      id: input.id,
      tokenHash: credential.tokenHash,
      tokenSalt: credential.tokenSalt,
    });
    await this.audit.record({
      action: "sales.portal_account.rotated",
      entityType: "portal_account",
      entityId: input.id,
      actorId: input.actorId ?? undefined,
      after: { partnerId: account.partnerId },
    });
    return { account: row!, credential: `${credential.tokenSalt}.${credential.tokenSecret}` };
  }

  // -- the scoped plane (the portal routes) -------------------------------

  /**
   * THE LOGIN (the ONE public pre-session route): hash the presented
   * credential, probe through the 0211 definer projection, re-validate
   * under RLS in the resolved tenant scope, flip INVITED → ACTIVE on the
   * first login, and mint the 12h HMAC session. Every failure class
   * (unknown token, malformed token, suspended account) renders the
   * IDENTICAL typed refusal (no oracle).
   */
  async login(input: { credential: string }): Promise<{
    sessionToken: string;
    account: { displayName: string; locale: "ar" | "en"; email: string | null };
    partner: { id: string; code: string; name: string; nameAr: string | null };
  }> {
    const tokenHash = hashPresentedCredential(input.credential.trim());
    const resolution = tokenHash === null
      ? undefined
      : await portalStore.resolveAccountByTokenHash(tokenHash);
    if (tokenHash === null || resolution === undefined) {
      // Shape-uniform: malformed, unknown, and suspended render the SAME
      // typed rejection (the probe never returns suspended rows).
      throw new PortalLoginInvalidError();
    }
    const partner = await withTenant(resolution.tenant_id, async () => {
      // The re-validation under RLS (the 038 discipline) + the login stamps.
      await portalStore.markAccountLogin(resolution.account_id);
      await this.audit.record({
        action: "sales.portal_login",
        entityType: "portal_account",
        entityId: resolution.account_id,
        after: { partnerId: resolution.partner_id },
      });
      return partnersStore.findPartnerById(resolution.partner_id);
    });
    const sessionToken = signPortalSession(
      resolution.account_id,
      (Date.now() / 1000) | 0,
      portalSessionSecret(),
    );
    return {
      sessionToken,
      account: {
        displayName: resolution.display_name,
        locale: resolution.account_locale,
        email: resolution.email,
      },
      partner: {
        id: resolution.partner_id,
        code: partner?.code ?? "",
        name: partner?.name ?? "",
        nameAr: partner?.nameAr ?? null,
      },
    };
  }

  /**
   * THE SESSION RESOLUTION (every portal route's first act): verify the
   * HMAC + window, then re-read the account row by PK through the 0211
   * projection — the suspended floor: a suspended account refuses at
   * EVERY subsequent request (the register IS the revocation list).
   */
  async resolveSession(sessionToken: string): Promise<PortalSession> {
    const verdict = verifyPortalSession(sessionToken, (Date.now() / 1000) | 0);
    if (!verdict.ok) {
      // Shape-uniform: missing, malformed, tampered, expired — the SAME
      // typed rejection (the SCIM bearer class).
      throw new PortalSessionInvalidError();
    }
    const resolution = await portalStore.resolveSessionAccount(verdict.accountId);
    if (resolution === undefined) {
      // Suspended (or deleted) since issuance — the same shape (no oracle).
      throw new PortalSessionInvalidError();
    }
    return {
      tenantId: resolution.tenant_id,
      accountId: resolution.account_id,
      partnerId: resolution.partner_id,
      contactId: resolution.contact_id,
      displayName: resolution.display_name,
      email: resolution.email,
      locale: resolution.account_locale,
    };
  }

  /** THE STATEMENT (the existing AR read — open items + aging, BR-028). */
  async statement(session: PortalSession, asOf: string): Promise<unknown> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
      throw new PortalDisputeInvalidError(`as-of must be an ISO date: ${asOf}`);
    }
    return withTenant(session.tenantId, () =>
      this.arQueries.statement({ customerId: session.partnerId, asOf }),
    );
  }

  /** THE INVOICES LIST (read-only, the customer's own rows). */
  async invoices(session: PortalSession, limit: number): Promise<unknown[]> {
    return withTenant(session.tenantId, () =>
      salesStore.listSalesInvoices({ customerId: session.partnerId, limit }),
    );
  }

  /** THE INVOICE DETAIL (read-only; a foreign invoice renders NOT_FOUND
   * identically to an unknown one — A7 parity at the portal plane). */
  async invoiceDetail(session: PortalSession, invoiceId: string): Promise<unknown> {
    return withTenant(session.tenantId, async () => {
      const invoice = await salesStore.findSalesInvoiceById(invoiceId);
      if (invoice === undefined || invoice.customerId !== session.partnerId) {
        throw new SalesInvoiceNotFoundError(invoiceId);
      }
      const lines = await salesStore.listSalesInvoiceLines(invoiceId);
      return { invoice, lines };
    });
  }

  /** THE PAYMENT LINKS (the 056 rows — rendered, never generated). */
  async paymentLinks(session: PortalSession, limit: number): Promise<unknown[]> {
    return withTenant(session.tenantId, () =>
      portalStore.listPaymentLinksForPartner(session.partnerId, limit),
    );
  }

  /**
   * THE DISPUTE (D-14: rate-limited 5/hour PER ACCOUNT + the honeypot —
   * the 059 precedent; routed to the support ticket pipeline as the
   * typed INVOICE_DISPUTE category). The invoice reference is optional;
   * when present it must be the customer's OWN invoice (A7 parity).
   */
  async submitDispute(input: {
    session: PortalSession;
    invoiceId: string | null;
    message: string;
    honeypot: string | null;
    submittedIp: string | null;
  }): Promise<{ ticketNo: string; threadToken: string; threadPath: string }> {
    if (!consumeDisputeBudget(input.session.accountId, Date.now())) {
      throw new RateLimitedError(3600);
    }
    if (input.honeypot !== null && input.honeypot !== "") {
      // The honeypot arm: a filled field is a bot — the typed refusal,
      // NEVER a DB row (the 059 class).
      throw new PortalDisputeInvalidError("the dispute form was submitted by a bot");
    }
    const message = input.message.trim();
    if (message.length < 10 || message.length > 10000) {
      throw new PortalDisputeInvalidError("the dispute message must be 10..10000 characters");
    }
    let invoiceNo: string | null = null;
    let partnerCode: string | null = null;
    await withTenant(input.session.tenantId, async () => {
      if (input.invoiceId !== null) {
        const invoice = await salesStore.findSalesInvoiceById(input.invoiceId);
        if (invoice === undefined || invoice.customerId !== input.session.partnerId) {
          // A7 parity: foreign == unknown.
          throw new SalesInvoiceNotFoundError(input.invoiceId);
        }
        invoiceNo = invoice.invoiceNo;
      }
      const partner = await partnersStore.findPartnerById(input.session.partnerId);
      partnerCode = partner?.code ?? null;
    });
    const result = await this.support.submitPortalDispute({
      requesterEmail:
        input.session.email ?? `portal-account-${input.session.accountId}@portal.invalid`,
      requesterName: input.session.displayName,
      subject: invoiceNo === null
        ? "Invoice dispute (customer portal)"
        : `Invoice dispute — ${invoiceNo}`,
      message,
      locale: input.session.locale,
      tenantId: input.session.tenantId,
      partnerCode,
      invoiceNo,
      submittedIp: input.submittedIp,
    });
    return {
      ticketNo: result.ticketNo,
      threadToken: result.threadToken,
      threadPath: `/support?t=${result.threadToken}`,
    };
  }
}
