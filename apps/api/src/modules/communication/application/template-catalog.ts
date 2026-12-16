/**
 * PHASE-041 (T-04 · FD-30) — the BUILTIN template catalog: the code-side
 * defaults every tenant starts from (the effective-template resolution:
 * tenant row || builtin fallback — a tenant never faces an empty
 * template). The catalog is also the documented variable contract (the
 * print-template variable documentation ships in DATA_DICTIONARY.md —
 * T-12): every variable is typed here (name, required, description).
 *
 * The 039/036 HANDOFF lands here: the dunning letters (WHATSAPP/SMS
 * persisting QUEUED since 036, EMAIL carrying the register-as-evidence
 * snapshot since 039) get their bilingual templates — dunning.step1..3
 * per channel. WhatsApp templates are TEMPLATE-MESSAGE shaped: the
 * declared variables map to the ordered positional body parameters the
 * adapter sends (WhatsApp's own discipline).
 */

import type { OutboundChannel } from "../domain/channel-port";

/** A typed variable declaration (the FD-30 variable contract). */
export interface TemplateVariable {
  readonly name: string;
  readonly required: boolean;
  readonly description?: string;
}

/** One builtin template (one channel × one locale). */
export interface BuiltinTemplate {
  readonly key: string;
  readonly channel: OutboundChannel;
  readonly locale: "ar" | "en";
  readonly module: string;
  readonly subject?: string;
  readonly body: string;
  readonly variables: readonly TemplateVariable[];
}

/** The declaration order IS the WhatsApp positional-parameter order. */
const CUSTOMER_NAME: TemplateVariable = {
  name: "customer_name",
  required: true,
  description: "The customer's display name / اسم العميل",
};
const INVOICE_NUMBER: TemplateVariable = {
  name: "invoice_number",
  required: true,
  description: "The invoice document number / رقم الفاتورة",
};
const AMOUNT_DUE: TemplateVariable = {
  name: "amount_due",
  required: true,
  description: "The formatted outstanding amount / المبلغ المستحق منسَّقاً",
};
const DUE_DATE: TemplateVariable = {
  name: "due_date",
  required: true,
  description: "The localized due date / تاريخ الاستحقاق مترجماً",
};
// PHASE-056 (W-100 — T-05, D-09): the payment-link delivery pair's own
// variables — the secure token-bearing payer URL (the 055 show-once
// discipline's own class: never a guessable sequence) + the link's expiry
// (the 30-day documented constant's localized reading).
const PAYMENT_URL: TemplateVariable = {
  name: "payment_url",
  required: true,
  description: "The secure payment-link URL (the token-bearing redirect) / رابط الدفع الآمن",
};
const EXPIRY_DATE: TemplateVariable = {
  name: "expiry_date",
  required: true,
  description: "The link's expiry date / تاريخ انتهاء صلاحية الرابط",
};

/**
 * PHASE-056 (W-100 — T-05, D-09): the payment-link delivery templates —
 * the secure link delivery through the 041 channels (the invoice →
 * hosted-checkout rail's own message pair). The body carries the
 * token-bearing payer URL (`payment_url`) + the invoice's amount + the
 * 30-day expiry reading; the same key rides every channel (EMAIL subject
 * required; WHATSAPP template-message shaped with the ordered positional
 * parameters; SMS body-only).
 */
function paymentLinkTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "payments.link",
      channel: "EMAIL",
      locale: "ar",
      module: "payments",
      subject: `رابط دفع الفاتورة {{invoice_number}} — {{amount_due}}`,
      body:
        `عزيزي/عزيزتي {{customer_name}},\n\n` +
        `يسعدنا إرسال رابط الدفع الآمن للفاتورة رقم {{invoice_number}} بمبلغ {{amount_due}}.\n\n` +
        `يمكنكم السداد عبر الرابط التالي (صالح حتى {{expiry_date}}):\n` +
        `{{payment_url}}\n\n` +
        `سيتم تحويلكم إلى صفحة الدفع الآمنة لدى مزوّد خدمة الدفع.\n\n` +
        `مع خالص التقدير،\nإدارة الحسابات`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, PAYMENT_URL, EXPIRY_DATE],
    },
    {
      key: "payments.link",
      channel: "EMAIL",
      locale: "en",
      module: "payments",
      subject: `Payment link — invoice {{invoice_number}} ({{amount_due}})`,
      body:
        `Dear {{customer_name}},\n\n` +
        `Here is your secure payment link for invoice {{invoice_number}} for {{amount_due}}.\n\n` +
        `You can settle it via the following link (valid until {{expiry_date}}):\n` +
        `{{payment_url}}\n\n` +
        `The link takes you to the hosted checkout page of our payment provider.\n\n` +
        `Kind regards,\nAccounts Receivable`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, PAYMENT_URL, EXPIRY_DATE],
    },
    {
      key: "payments.link",
      channel: "WHATSAPP",
      locale: "ar",
      module: "payments",
      body:
        `مرحباً {{customer_name}}، رابط الدفع الآمن للفاتورة {{invoice_number}} بمبلغ ` +
        `{{amount_due}} (صالح حتى {{expiry_date}}): {{payment_url}}`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, EXPIRY_DATE, PAYMENT_URL],
    },
    {
      key: "payments.link",
      channel: "WHATSAPP",
      locale: "en",
      module: "payments",
      body:
        `Hello {{customer_name}}, your secure payment link for invoice {{invoice_number}} ` +
        `({{amount_due}}, valid until {{expiry_date}}): {{payment_url}}`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, EXPIRY_DATE, PAYMENT_URL],
    },
    {
      key: "payments.link",
      channel: "SMS",
      locale: "ar",
      module: "payments",
      body: `رابط دفع الفاتورة {{invoice_number}} بمبلغ {{amount_due}} (حتى {{expiry_date}}): {{payment_url}}`,
      variables: [INVOICE_NUMBER, AMOUNT_DUE, EXPIRY_DATE, PAYMENT_URL],
    },
    {
      key: "payments.link",
      channel: "SMS",
      locale: "en",
      module: "payments",
      body: `Payment link for invoice {{invoice_number}} ({{amount_due}}, until {{expiry_date}}): {{payment_url}}`,
      variables: [INVOICE_NUMBER, AMOUNT_DUE, EXPIRY_DATE, PAYMENT_URL],
    },
  ];
}

/**
 * PHASE-056 (W-108 — T-13, D-12, S-13): the carrier-milestone notification
 * templates — the "where is my order" answer delivered through the 041
 * channels (the invoice shipment panel's own message pair). The body
 * carries the invoice number + the tracking number + the milestone
 * description + the customer's name.
 */
const TRACKING_NUMBER: TemplateVariable = {
  name: "tracking_number",
  required: true,
  description: "The carrier's tracking number / رقم تتبع الشحنة",
};
const MILESTONE_DESCRIPTION: TemplateVariable = {
  name: "milestone_description",
  required: true,
  description: "The milestone's own description (the carrier's event) / وصف المرحلة",
};

function shipmentMilestoneTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "shipments.milestone",
      channel: "EMAIL",
      locale: "ar",
      module: "integrations",
      subject: `تحديث حالة الشحنة للفاتورة {{invoice_number}} — {{milestone_description}}`,
      body:
        `عزيزي/عزيزتي {{customer_name}}،\n\n` +
        `نودعكم علماً بأن حالة شحنتكم المتعلقة بالفاتورة رقم {{invoice_number}} قد تحدّثت:\n` +
        `المرحلة: {{milestone_description}}\n\n` +
        `يمكنكم تتبع الشحنة عبر رقم التتبع: {{tracking_number}}\n\n` +
        `مع خالص التقدير،\nإدارة الشحن`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, TRACKING_NUMBER, MILESTONE_DESCRIPTION],
    },
    {
      key: "shipments.milestone",
      channel: "EMAIL",
      locale: "en",
      module: "integrations",
      subject: `Shipment update — invoice {{invoice_number}}: {{milestone_description}}`,
      body:
        `Dear {{customer_name}},\n\n` +
        `The status of your shipment for invoice {{invoice_number}} has been updated:\n` +
        `Milestone: {{milestone_description}}\n\n` +
        `You can track your shipment with tracking number: {{tracking_number}}\n\n` +
        `Kind regards,\nShipping Desk`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, TRACKING_NUMBER, MILESTONE_DESCRIPTION],
    },
    {
      key: "shipments.milestone",
      channel: "WHATSAPP",
      locale: "ar",
      module: "integrations",
      body:
        `مرحباً {{customer_name}}، تحديث الشحنة للفاتورة {{invoice_number}}: ` +
        `{{milestone_description}} (رقم التتبع: {{tracking_number}})`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, MILESTONE_DESCRIPTION, TRACKING_NUMBER],
    },
    {
      key: "shipments.milestone",
      channel: "WHATSAPP",
      locale: "en",
      module: "integrations",
      body:
        `Hello {{customer_name}}, shipment update for invoice {{invoice_number}}: ` +
        `{{milestone_description}} (tracking number: {{tracking_number}})`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, MILESTONE_DESCRIPTION, TRACKING_NUMBER],
    },
    {
      key: "shipments.milestone",
      channel: "SMS",
      locale: "ar",
      module: "integrations",
      body: `تحديث الشحنة للفاتورة {{invoice_number}}: {{milestone_description}} (التتبع: {{tracking_number}})`,
      variables: [INVOICE_NUMBER, MILESTONE_DESCRIPTION, TRACKING_NUMBER],
    },
    {
      key: "shipments.milestone",
      channel: "SMS",
      locale: "en",
      module: "integrations",
      body: `Shipment update for invoice {{invoice_number}}: {{milestone_description}} (tracking: {{tracking_number}})`,
      variables: [INVOICE_NUMBER, MILESTONE_DESCRIPTION, TRACKING_NUMBER],
    },
  ];
}

// PHASE-057 (W-120 — T-05, D-06): the scheduled-report delivery's own
// variables — the report's identity + THE ARTIFACT URL (the attachment
// honesty's own contract: the 041 outbox is text/plain single-part, so the
// delivery body carries the signed artifact URL + the summary table; the
// per-channel capability flags on the schedule record the fallback) + the
// honest row count + the computed-at stamp.
const SCHEDULE_RECIPIENT_NAME: TemplateVariable = {
  name: "recipient_name",
  required: true,
  description: "The recipient user's display name / اسم المستخدم المستلم",
};
const SCHEDULE_REPORT_NAME: TemplateVariable = {
  name: "report_name",
  required: true,
  description: "The scheduled report definition's name / اسم تقرير الجدولة",
};
const SCHEDULE_NO: TemplateVariable = {
  name: "schedule_no",
  required: true,
  description: "The schedule's SC- number / رقم الجدولة",
};
const SCHEDULE_ARTIFACT_URL: TemplateVariable = {
  name: "artifact_url",
  required: true,
  description: "The signed artifact download URL (short-lived) / رابط تنزيل الملف الموقّع المؤقت",
};
const SCHEDULE_ROW_COUNT: TemplateVariable = {
  name: "row_count",
  required: true,
  description: "The artifact's row count / عدد صفوف النتيجة",
};
const SCHEDULE_COMPUTED_AT: TemplateVariable = {
  name: "computed_at",
  required: true,
  description: "The run's computed-at timestamp (ISO-8601) / وقت احتساب التشغيل",
};

/**
 * PHASE-057 (W-120 — T-05, D-06): the scheduled-report delivery templates —
 * the F-7 closure's own message pair. THE ATTACHMENT HONESTY (the phase doc
 * §7's own mitigation): the 041 outbox is text/plain single-part (no
 * attachment concept — verified); the honest delivery is the signed URL +
 * the summary in the rendered body, with the per-channel capability flags
 * on the schedule and the fallback RECORDED in the delivery log. The same
 * `analytics.schedule` key rides EMAIL (subject required) and WHATSAPP
 * (template-message shaped with the ordered positional parameters).
 */
function scheduleDeliveryTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "analytics.schedule",
      channel: "EMAIL",
      locale: "ar",
      module: "analytics",
      subject: `التقرير المجدول {{report_name}} — الجدولة {{schedule_no}}`,
      body:
        `مرحباً {{recipient_name}},\n\n` +
        `تم تنفيذ التقرير المجدول «{{report_name}}» (الجدولة {{schedule_no}}) ` +
        `بتاريخ {{computed_at}} — عدد الصفوف: {{row_count}}.\n\n` +
        `يمكنكم تنزيل الملف من الرابط الموقّع التالي (صالح لمدة محدودة):\n` +
        `{{artifact_url}}\n\n` +
        `مع خالص التقدير،\nمنصة ERP`,
      variables: [
        SCHEDULE_RECIPIENT_NAME,
        SCHEDULE_REPORT_NAME,
        SCHEDULE_NO,
        SCHEDULE_ARTIFACT_URL,
        SCHEDULE_ROW_COUNT,
        SCHEDULE_COMPUTED_AT,
      ],
    },
    {
      key: "analytics.schedule",
      channel: "EMAIL",
      locale: "en",
      module: "analytics",
      subject: `Scheduled report {{report_name}} — schedule {{schedule_no}}`,
      body:
        `Hello {{recipient_name}},\n\n` +
        `The scheduled report "{{report_name}}" (schedule {{schedule_no}}) completed on ` +
        `{{computed_at}} — {{row_count}} row(s).\n\n` +
        `Download the artifact from the signed URL below (valid for a limited window):\n` +
        `{{artifact_url}}\n\n` +
        `Kind regards,\nThe ERP platform`,
      variables: [
        SCHEDULE_RECIPIENT_NAME,
        SCHEDULE_REPORT_NAME,
        SCHEDULE_NO,
        SCHEDULE_ARTIFACT_URL,
        SCHEDULE_ROW_COUNT,
        SCHEDULE_COMPUTED_AT,
      ],
    },
    {
      key: "analytics.schedule",
      channel: "WHATSAPP",
      locale: "ar",
      module: "analytics",
      body:
        `مرحباً {{recipient_name}}، التقرير المجدول «{{report_name}}» ` +
        `({{schedule_no}}) جاهز — {{row_count}} صفوف ({{computed_at}}). ` +
        `التنزيل: {{artifact_url}}`,
      variables: [
        SCHEDULE_RECIPIENT_NAME,
        SCHEDULE_REPORT_NAME,
        SCHEDULE_NO,
        SCHEDULE_ROW_COUNT,
        SCHEDULE_COMPUTED_AT,
        SCHEDULE_ARTIFACT_URL,
      ],
    },
    {
      key: "analytics.schedule",
      channel: "WHATSAPP",
      locale: "en",
      module: "analytics",
      body:
        `Hello {{recipient_name}}, the scheduled report "{{report_name}}" ` +
        `({{schedule_no}}) is ready — {{row_count}} row(s) ({{computed_at}}). ` +
        `Download: {{artifact_url}}`,
      variables: [
        SCHEDULE_RECIPIENT_NAME,
        SCHEDULE_REPORT_NAME,
        SCHEDULE_NO,
        SCHEDULE_ROW_COUNT,
        SCHEDULE_COMPUTED_AT,
        SCHEDULE_ARTIFACT_URL,
      ],
    },
  ];
}

// PHASE-057 (W-121 — T-06, D-07): the report-alert channel notifications'
// own variables — the alert's identity + THE BREACH READING (the measured
// value + the threshold + the operator's localized reading) + the honest
// as-of stamp (the evaluation window's own moment).
const ALERT_USER_NAME: TemplateVariable = {
  name: "user_name",
  required: true,
  description: "The recipient user's display name / اسم المستخدم المستلم",
};
const ALERT_NAME: TemplateVariable = {
  name: "alert_name",
  required: true,
  description: "The alert's name / اسم التنبيه",
};
const ALERT_NO: TemplateVariable = {
  name: "alert_no",
  required: true,
  description: "The alert's RA- number / رقم التنبيه",
};
const ALERT_VALUE: TemplateVariable = {
  name: "measured_value",
  required: true,
  description: "The measured value at the breach / القيمة المقاسة عند المخالفة",
};
const ALERT_THRESHOLD: TemplateVariable = {
  name: "threshold",
  required: true,
  description: "The alert's threshold / العتبة",
};
const ALERT_OPERATOR: TemplateVariable = {
  name: "condition",
  required: true,
  description: "The breach condition's localized reading / قراءة شرط المخالفة",
};
const ALERT_AS_OF: TemplateVariable = {
  name: "as_of",
  required: true,
  description: "The evaluation's as-of timestamp (ISO-8601) / وقت التقييم",
};

/**
 * PHASE-057 (W-121 — T-06, D-07): the report-alert channel-notification
 * templates — the threshold-breach notifications through the 041 channels
 * (IN_APP rides the notification center's own inbox — the 'analytics'
 * category; EMAIL + WHATSAPP ride these). The body carries the breach
 * reading (the measured value × the threshold × the condition); the same
 * `analytics.alert` key rides every channel.
 */
function reportAlertTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "analytics.alert",
      channel: "EMAIL",
      locale: "ar",
      module: "analytics",
      subject: `تنبيه: {{alert_name}} — القيمة {{measured_value}} {{condition}} {{threshold}}`,
      body:
        `مرحباً {{user_name}},\n\n` +
        `تم تقييم التنبيه «{{alert_name}}» ({{alert_no}}) بتاريخ {{as_of}} وخالفت القيمة:\n` +
        `القيمة المقاسة: {{measured_value}}\n` +
        `الشرط: {{condition}} {{threshold}}\n\n` +
        `راجعوا لوحة التنبيهات في منصة ERP.`,
      variables: [
        ALERT_USER_NAME,
        ALERT_NAME,
        ALERT_NO,
        ALERT_VALUE,
        ALERT_THRESHOLD,
        ALERT_OPERATOR,
        ALERT_AS_OF,
      ],
    },
    {
      key: "analytics.alert",
      channel: "EMAIL",
      locale: "en",
      module: "analytics",
      subject: `Alert: {{alert_name}} — value {{measured_value}} {{condition}} {{threshold}}`,
      body:
        `Hello {{user_name}},\n\n` +
        `The alert "{{alert_name}}" ({{alert_no}}) was evaluated on {{as_of}} and the threshold was breached:\n` +
        `Measured value: {{measured_value}}\n` +
        `Condition: {{condition}} {{threshold}}\n\n` +
        `Review the alerts board on the ERP platform.`,
      variables: [
        ALERT_USER_NAME,
        ALERT_NAME,
        ALERT_NO,
        ALERT_VALUE,
        ALERT_THRESHOLD,
        ALERT_OPERATOR,
        ALERT_AS_OF,
      ],
    },
    {
      key: "analytics.alert",
      channel: "WHATSAPP",
      locale: "ar",
      module: "analytics",
      body:
        `مرحباً {{user_name}}، تنبيه «{{alert_name}}» ({{alert_no}}): ` +
        `القيمة {{measured_value}} {{condition}} {{threshold}} ({{as_of}}).`,
      variables: [
        ALERT_USER_NAME,
        ALERT_NAME,
        ALERT_NO,
        ALERT_VALUE,
        ALERT_THRESHOLD,
        ALERT_OPERATOR,
        ALERT_AS_OF,
      ],
    },
    {
      key: "analytics.alert",
      channel: "WHATSAPP",
      locale: "en",
      module: "analytics",
      body:
        `Hello {{user_name}}, alert "{{alert_name}}" ({{alert_no}}): ` +
        `value {{measured_value}} {{condition}} {{threshold}} ({{as_of}}).`,
      variables: [
        ALERT_USER_NAME,
        ALERT_NAME,
        ALERT_NO,
        ALERT_VALUE,
        ALERT_THRESHOLD,
        ALERT_OPERATOR,
        ALERT_AS_OF,
      ],
    },
  ];
}

function dunningTemplates(): BuiltinTemplate[] {
  const steps: { key: string; days: string; arDays: string; escalate: boolean }[] = [
    { key: "dunning.step1", days: "7", arDays: "٧", escalate: false },
    { key: "dunning.step2", days: "14", arDays: "١٤", escalate: false },
    { key: "dunning.step3", days: "30", arDays: "٣٠", escalate: true },
  ];
  const templates: BuiltinTemplate[] = [];
  for (const step of steps) {
    const escalateSuffixAr = step.escalate ? " وقد أحيل ملفكم إلى إجراءات التحصيل النهائية." : "";
    const escalateSuffixEn = step.escalate
      ? " Your account has now been referred to final collection procedures."
      : "";
    templates.push(
      {
        key: step.key,
        channel: "EMAIL",
        locale: "ar",
        module: "collections",
        subject: `تذكير بمستحقاتكم — فاتورة {{invoice_number}}`,
        body:
          `عزيزي/عزيزتي {{customer_name}},\n\n` +
          `نودّ تذكيركم بأن الفاتورة رقم {{invoice_number}} بمبلغ {{amount_due}} قد تجاوزت ` +
          `تاريخ استحقاقها بـ ${step.arDays} يوماً${escalateSuffixAr}\n\n` +
          `يشرفنا تسديد المستحق عبر البوابة أو التحويل البنكي. لأي استفسار نحن في خدمتكم.\n\n` +
          `مع خالص التقدير،\nإدارة الحسابات`,
        variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE],
      },
      {
        key: step.key,
        channel: "EMAIL",
        locale: "en",
        module: "collections",
        subject: `Payment reminder — invoice {{invoice_number}}`,
        body:
          `Dear {{customer_name}},\n\n` +
          `This is a reminder that invoice {{invoice_number}} for {{amount_due}} is now ` +
          `${step.days} day(s) past its due date.${escalateSuffixEn}\n\n` +
          `We would appreciate settlement via the portal or bank transfer. Please reach out ` +
          `with any questions.\n\nKind regards,\nAccounts Receivable`,
        variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE],
      },
      {
        key: step.key,
        channel: "WHATSAPP",
        locale: "ar",
        module: "collections",
        body:
          `مرحباً {{customer_name}}، تذكير بمستحقاتكم: الفاتورة {{invoice_number}} بمبلغ ` +
          `{{amount_due}} متأخرة ${step.arDays} يوماً${step.escalate ? " ويُرجى التواصل فوراً." : "。"}`,
        variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE],
      },
      {
        key: step.key,
        channel: "WHATSAPP",
        locale: "en",
        module: "collections",
        body:
          `Hello {{customer_name}}, a reminder that invoice {{invoice_number}} for ` +
          `{{amount_due}} is ${step.days} day(s) overdue${step.escalate ? " — please contact us urgently." : "."}`,
        variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE],
      },
      {
        key: step.key,
        channel: "SMS",
        locale: "ar",
        module: "collections",
        body: `تذكير: فاتورتكم {{invoice_number}} بمبلغ {{amount_due}} متأخرة ${step.arDays} يوماً. {{customer_name}}`,
        variables: [INVOICE_NUMBER, AMOUNT_DUE, CUSTOMER_NAME],
      },
      {
        key: step.key,
        channel: "SMS",
        locale: "en",
        module: "collections",
        body: `Reminder: invoice {{invoice_number}} ({{amount_due}}) is ${step.days} day(s) overdue. — {{customer_name}}`,
        variables: [INVOICE_NUMBER, AMOUNT_DUE, CUSTOMER_NAME],
      },
    );
  }
  return templates;
}

function digestTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "digest.daily",
      channel: "EMAIL",
      locale: "ar",
      module: "digest",
      subject: "ملخص اليوم — ما يحتاج انتباهكم",
      body:
        `صباح الخير {{user_name}},\n\n` +
        `ما يحتاج انتباهكم اليوم:\n` +
        `- فواتير متأخرة: {{overdue_invoices}}\n` +
        `- موافقات معلّقة: {{pending_approvals}}\n` +
        `- أصناف تحت حد الطلب: {{low_stock_items}}\n` +
        `- ضمانات تنتهي قريباً: {{expiring_warranties}}\n\n` +
        `تفاصيل أكثر في لوحة التحكم.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "overdue_invoices", required: true, description: "Count of overdue sales invoices / عدد الفواتير المتأخرة" },
        { name: "pending_approvals", required: true, description: "Count of approvals pending / عدد الموافقات المعلّقة" },
        { name: "low_stock_items", required: true, description: "Count of items below reorder / عدد الأصناف تحت حد الطلب" },
        { name: "expiring_warranties", required: true, description: "Count of warranties expiring soon / عدد الضمانات المنتهية قريباً" },
      ],
    },
    {
      key: "digest.daily",
      channel: "EMAIL",
      locale: "en",
      module: "digest",
      subject: "Your daily digest — what needs attention",
      body:
        `Good morning {{user_name}},\n\n` +
        `What needs your attention today:\n` +
        `- Overdue invoices: {{overdue_invoices}}\n` +
        `- Approvals pending: {{pending_approvals}}\n` +
        `- Items below reorder: {{low_stock_items}}\n` +
        `- Warranties expiring soon: {{expiring_warranties}}\n\n` +
        `More detail on your dashboard.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "overdue_invoices", required: true, description: "Count of overdue sales invoices / عدد الفواتير المتأخرة" },
        { name: "pending_approvals", required: true, description: "Count of approvals pending / عدد الموافقات المعلّقة" },
        { name: "low_stock_items", required: true, description: "Count of items below reorder / عدد الأصناف تحت حد الطلب" },
        { name: "expiring_warranties", required: true, description: "Count of warranties expiring soon / عدد الضمانات المنتهية قريباً" },
      ],
    },
  ];
}

function nudgeTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "nudge.invoice_due",
      channel: "EMAIL",
      locale: "ar",
      module: "invoice_overdue",
      subject: "اقترب موعد استحقاق الفاتورة {{invoice_number}}",
      body:
        `عزيزي/عزيزتي {{customer_name}},\n\n` +
        `نودّ إعلامكم بأن الفاتورة رقم {{invoice_number}} بمبلغ {{amount_due}} تستحق في ` +
        `{{due_date}}.\n\nيشرفنا التسديد قبل الموعد.`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.invoice_due",
      channel: "EMAIL",
      locale: "en",
      module: "invoice_overdue",
      subject: "Invoice {{invoice_number}} is due soon",
      body:
        `Dear {{customer_name}},\n\n` +
        `A gentle reminder that invoice {{invoice_number}} for {{amount_due}} is due on ` +
        `{{due_date}}.\n\nWe appreciate settlement before the due date.`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.invoice_due",
      channel: "WHATSAPP",
      locale: "ar",
      module: "invoice_overdue",
      body: `مرحباً {{customer_name}}، الفاتورة {{invoice_number}} بمبلغ {{amount_due}} تستحق في {{due_date}}.`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.invoice_due",
      channel: "WHATSAPP",
      locale: "en",
      module: "invoice_overdue",
      body: `Hello {{customer_name}}, invoice {{invoice_number}} for {{amount_due}} is due on {{due_date}}.`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.invoice_due",
      channel: "SMS",
      locale: "ar",
      module: "invoice_overdue",
      body: `تذكير: الفاتورة {{invoice_number}} بمبلغ {{amount_due}} تستحق في {{due_date}}.`,
      variables: [INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.invoice_due",
      channel: "SMS",
      locale: "en",
      module: "invoice_overdue",
      body: `Reminder: invoice {{invoice_number}} ({{amount_due}}) is due on {{due_date}}.`,
      variables: [INVOICE_NUMBER, AMOUNT_DUE, DUE_DATE],
    },
    {
      key: "nudge.task_due",
      channel: "EMAIL",
      locale: "ar",
      module: "crm",
      subject: "مهمة تستحق قريباً: {{task_title}}",
      body:
        `مرحباً {{user_name}},\n\n` +
        `المهمة «{{task_title}}» تستحق في {{due_date}} — هذه رسالة تذكير استباقية.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "task_title", required: true, description: "The task title / عنوان المهمة" },
        DUE_DATE,
      ],
    },
    {
      key: "nudge.task_due",
      channel: "EMAIL",
      locale: "en",
      module: "crm",
      subject: "Task due soon: {{task_title}}",
      body:
        `Hello {{user_name}},\n\n` +
        `The task "{{task_title}}" is due on {{due_date}} — this is a proactive reminder.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "task_title", required: true, description: "The task title / عنوان المهمة" },
        DUE_DATE,
      ],
    },
    {
      key: "nudge.contract_renewal",
      channel: "EMAIL",
      locale: "ar",
      module: "crm",
      subject: "عقد {{contract_number}} مؤهل للتجديد قريباً",
      body:
        `مرحباً {{user_name}},\n\n` +
        `عقد «{{contract_number}}» مع {{partner_name}} ينتهي في {{renewal_date}} — ` +
        `هذه رسالة تذكير استباقية لمراجعة التجديد.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "contract_number", required: true, description: "The contract number / رقم العقد" },
        { name: "partner_name", required: true, description: "The partner's name / اسم الشريك" },
        { name: "renewal_date", required: true, description: "The renewal date / تاريخ التجديد" },
      ],
    },
    {
      key: "nudge.contract_renewal",
      channel: "EMAIL",
      locale: "en",
      module: "crm",
      subject: "Contract {{contract_number}} is up for renewal",
      body:
        `Hello {{user_name}},\n\n` +
        `Contract "{{contract_number}}" with {{partner_name}} ends on {{renewal_date}} — ` +
        `this is a proactive renewal reminder.`,
      variables: [
        { name: "user_name", required: true, description: "The user's display name / اسم المستخدم" },
        { name: "contract_number", required: true, description: "The contract number / رقم العقد" },
        { name: "partner_name", required: true, description: "The partner's name / اسم الشريك" },
        { name: "renewal_date", required: true, description: "The renewal date / تاريخ التجديد" },
      ],
    },
  ];
}

// PHASE-061 (W-198 — T-06, D-06): THE POS E-RECEIPT TEMPLATES — the
// `pos.e_receipt` builtin pair (EMAIL + WHATSAPP × AR/EN). The variables
// are the SAFE receipt vocabulary only (the port's whitelist law — the
// invoice number, the date, the gross total, the customer's name):
// never item lines, never tender references, never card numbers. The
// e-receipt is a TRANSACTIONAL send (the checkout toggle honored per
// sale — NONE|EMAIL|WHATSAPP|BOTH; no consent purpose ever declared).
const RECEIPT_TOTAL: TemplateVariable = {
  name: "total_amount",
  required: true,
  description: "The sale's formatted gross total / إجمالي البيع منسَّقاً",
};
const RECEIPT_DATE: TemplateVariable = {
  name: "invoice_date",
  required: true,
  description: "The sale's date / تاريخ البيع",
};

function posEReceiptTemplates(): BuiltinTemplate[] {
  return [
    {
      key: "pos.e_receipt",
      channel: "EMAIL",
      locale: "ar",
      module: "pos",
      subject: `إيصالك الإلكتروني — فاتورة {{invoice_number}}`,
      body:
        `عزيزي/عزيزتي {{customer_name}}،\n\n` +
        `شكراً لزيارتكم! هذا إيصالكم الإلكتروني للفاتورة رقم {{invoice_number}} ` +
        `بتاريخ {{invoice_date}} بإجمالي {{total_amount}}.\n\n` +
        `يمكنكم الرجوع إلى هذا الإيصال عند الحاجة.\n\n` +
        `مع خالص التقدير،\n` +
        `إدارة نقطة البيع`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, RECEIPT_DATE, RECEIPT_TOTAL],
    },
    {
      key: "pos.e_receipt",
      channel: "EMAIL",
      locale: "en",
      module: "pos",
      subject: `Your e-receipt — invoice {{invoice_number}}`,
      body:
        `Dear {{customer_name}},\n\n` +
        `Thank you for your visit! This is your electronic receipt for invoice ` +
        `{{invoice_number}} dated {{invoice_date}}, total {{total_amount}}.\n\n` +
        `Keep this receipt for your records.\n\n` +
        `Kind regards,\n` +
        `The point of sale team`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, RECEIPT_DATE, RECEIPT_TOTAL],
    },
    {
      key: "pos.e_receipt",
      channel: "WHATSAPP",
      locale: "ar",
      module: "pos",
      body:
        `مرحباً {{customer_name}}، إيصالكم الإلكتروني للفاتورة رقم {{invoice_number}} ` +
        `بتاريخ {{invoice_date}} بإجمالي {{total_amount}}. شكراً لزيارتكم!`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, RECEIPT_DATE, RECEIPT_TOTAL],
    },
    {
      key: "pos.e_receipt",
      channel: "WHATSAPP",
      locale: "en",
      module: "pos",
      body:
        `Hello {{customer_name}}, your e-receipt for invoice {{invoice_number}} ` +
        `(dated {{invoice_date}}, total {{total_amount}}). Thank you for your visit!`,
      variables: [CUSTOMER_NAME, INVOICE_NUMBER, RECEIPT_DATE, RECEIPT_TOTAL],
    },
  ];
}

/**
 * The builtin catalog. Keys are stable public identifiers — NEVER rename
 * (saved dunning ladders reference templateKey values; the completion
 * report lists the full catalog).
 */
// PHASE-064 (W-250 — T-03, D-19): the AI cost-cap operator notice —
// the threshold-fraction alert + the hard-stop crossing edge (the
// crossing-edge law: at most one notice per kind per period, by
// construction). EMAIL ar/en (the owner's own notice surface).
// THE 2026-12-16 W-250 KEY-SHAPE CATCH (the F1 underscore law's FOURTH
// instance class — caught at the first DB run, repaired in the same
// increment): the template-key shape floor
// ck_outbound_messages_template_key_shape (0064) admits
// ^[a-z][a-z0-9_.]{2,80}$ — underscore segments ONLY; the first
// authoring's `ai.cost-cap` (hyphenated) was refused at the first
// notice insert; the key is `ai.cost_cap` everywhere (the 0232
// prayer_hints / 0122 ic_trade / 0152 bi_feeds class).
export const AI_COST_CAP_TEMPLATE_KEY = "ai.cost_cap";

function aiCostCapTemplates(): BuiltinTemplate[] {
  const SPENT_AMOUNT: TemplateVariable = {
    name: "spent_amount",
    required: true,
    description: "The month-to-date spend / المبلغ المستهلك هذا الشهر",
  };
  const CAP_AMOUNT: TemplateVariable = {
    name: "cap_amount",
    required: true,
    description: "The monthly cap / السقف الشهري",
  };
  const COST_CURRENCY: TemplateVariable = {
    name: "cost_currency",
    required: true,
    description: "The cost currency / عملة التكلفة",
  };
  const PERIOD: TemplateVariable = {
    name: "period",
    required: true,
    description: "The accounting period (YYYY-MM) / الفترة المحاسبية",
  };
  const ALERT_KIND: TemplateVariable = {
    name: "alert_kind",
    required: true,
    description: "The alert kind (threshold or hard cap) / نوع التنبيه",
  };
  return [
    {
      key: AI_COST_CAP_TEMPLATE_KEY,
      channel: "EMAIL",
      locale: "ar",
      module: "ai",
      subject: `تنبيه تكلفة الذكاء الاصطناعي ({{alert_kind}}) — {{period}}`,
      body:
        `مرحباً،\n\n` +
        `استُهلك من ميزانية الذكاء الاصطناعي لهذا الشهر ({{period}}) مبلغ ` +
        `{{spent_amount}} {{cost_currency}} من سقف {{cap_amount}} {{cost_currency}} — ` +
        `{{alert_kind}}.\n\n` +
        `يمكن للمالك رفع السقف من إعدادات الذكاء الاصطناعي؛ الوصول إلى السقف الصارم ` +
        `يوقف كل نداء خاضع للفاتورة فوراً.\n\n` +
        `مع خالص التقدير،\nمنصة ERP`,
      variables: [SPENT_AMOUNT, CAP_AMOUNT, COST_CURRENCY, PERIOD, ALERT_KIND],
    },
    {
      key: AI_COST_CAP_TEMPLATE_KEY,
      channel: "EMAIL",
      locale: "en",
      module: "ai",
      subject: `AI cost alert ({{alert_kind}}) — {{period}}`,
      body:
        `Hello,\n\n` +
        `The AI spend for {{period}} has reached {{spent_amount}} {{cost_currency}} ` +
        `of the {{cap_amount}} {{cost_currency}} monthly cap — {{alert_kind}}.\n\n` +
        `The owner can raise the cap in the AI settings; reaching the hard cap ` +
        `stops every billable call immediately.\n\n` +
        `Kind regards,\nThe ERP platform`,
      variables: [SPENT_AMOUNT, CAP_AMOUNT, COST_CURRENCY, PERIOD, ALERT_KIND],
    },
  ];
}

export const BUILTIN_TEMPLATES: readonly BuiltinTemplate[] = Object.freeze([
  ...dunningTemplates(),
  ...digestTemplates(),
  ...nudgeTemplates(),
  ...paymentLinkTemplates(),
  ...posEReceiptTemplates(),
  ...shipmentMilestoneTemplates(),
  ...scheduleDeliveryTemplates(),
  ...reportAlertTemplates(),
  ...aiCostCapTemplates(),
]);

const BUILTIN_INDEX = new Map(
  BUILTIN_TEMPLATES.map((template) => [
    `${template.key}|${template.channel}|${template.locale}`,
    template,
  ]),
);

export function findBuiltinTemplate(
  key: string,
  channel: OutboundChannel,
  locale: "ar" | "en",
): BuiltinTemplate | undefined {
  return BUILTIN_INDEX.get(`${key}|${channel}|${locale}`);
}

/** The full builtin variable contract (the DATA_DICTIONARY source). */
export function builtinVariableCatalog(): ReadonlyArray<{
  readonly key: string;
  readonly channel: OutboundChannel;
  readonly locale: "ar" | "en";
  readonly variables: readonly TemplateVariable[];
}> {
  return BUILTIN_TEMPLATES.map((template) => ({
    key: template.key,
    channel: template.channel,
    locale: template.locale,
    variables: template.variables,
  }));
}
