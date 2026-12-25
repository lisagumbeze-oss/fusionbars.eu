'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Mail,
  MessageSquare,
  Monitor,
  Paperclip,
  Send,
  Smartphone,
  Truck,
  X,
} from 'lucide-react';
import {
  CONFIGURED_CARRIERS,
  ORDER_UPDATE_LIMITS,
  OrderSnapshotForUpdate,
  OrderUpdateAttachmentInput,
  OrderUpdateDraftInput,
  OrderUpdateEmailService,
  OrderUpdateStructuredFields,
  OrderUpdateSubtype,
  OrderUpdateType,
} from '@/domain/orders/OrderUpdateEmailService';
import {
  generateOrderAttachmentPdfAction,
  getOrderUpdateDefaultsAction,
  previewOrderUpdateEmailAction,
  sendOrderUpdateEmailAction,
  sendTestOrderUpdateEmailAction,
} from '@/actions/order-updates';
import type { OrderUpdateRecord } from '@/domain/orders/OrderUpdateStore';
import type { EmailAttempt } from '@/services/email/EmailDeliveryLedger';
import { OrderStatus, RoleName } from '@/types';

interface Props {
  orderId: string;
  actorRole: RoleName;
  actorId: string;
  adminEmail: string;
  onClose: () => void;
  onOrderUpdated?: () => void;
}

const SUBTYPE_MAP: Record<OrderUpdateType, Array<{ id: OrderUpdateSubtype; label: string }>> = {
  payment: [
    { id: 'payment_instructions', label: 'Payment instructions' },
    { id: 'payment_reminder', label: 'Payment reminder' },
    { id: 'payment_link', label: 'Payment link' },
    { id: 'payment_received', label: 'Payment received confirmation' },
  ],
  tracking: [
    { id: 'shipped', label: 'Shipped' },
    { id: 'out_for_delivery', label: 'Out for delivery' },
    { id: 'pickup_ready', label: 'Pickup ready' },
    { id: 'delay_notice', label: 'Delivery delay' },
    { id: 'delivered_proof', label: 'Delivered with proof' },
  ],
  message: [{ id: 'custom_message', label: 'Custom message' }],
  request: [{ id: 'info_request', label: 'Request for information or confirmation' }],
};

function makeClientUuid(): string {
  return `upd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function OrderUpdateComposerModal({
  orderId,
  actorRole,
  actorId,
  adminEmail,
  onClose,
  onOrderUpdated,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [order, setOrder] = useState<OrderSnapshotForUpdate | null>(null);
  const [history, setHistory] = useState<OrderUpdateRecord[]>([]);
  const [ledger, setLedger] = useState<EmailAttempt[]>([]);
  const [activeView, setActiveView] = useState<'compose' | 'timeline'>('compose');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [updateId, setUpdateId] = useState<string>(() => makeClientUuid());
  const [type, setType] = useState<OrderUpdateType>('tracking');
  const [subtype, setSubtype] = useState<OrderUpdateSubtype>('shipped');
  const [subject, setSubject] = useState('');
  const [note, setNote] = useState('');
  const [fields, setFields] = useState<OrderUpdateStructuredFields>({});
  const [attachments, setAttachments] = useState<OrderUpdateAttachmentInput[]>([]);
  const [linkedStatus, setLinkedStatus] = useState<OrderStatus | ''>('');
  const [copyToAdmin, setCopyToAdmin] = useState(false);
  const [confirmPaidOverride, setConfirmPaidOverride] = useState(false);
  const [confirmDuplicateSend, setConfirmDuplicateSend] = useState(false);
  const [confirmBankChecked, setConfirmBankChecked] = useState(false);

  // Preview state
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState<{
    previewId: string;
    subject: string;
    html: string;
    text: string;
    recipient: string;
    warnings: string[];
  } | null>(null);
  const [previewTab, setPreviewTab] = useState<'desktop' | 'mobile' | 'text'>('desktop');

  // Send state
  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [attachingPdf, setAttachingPdf] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function loadDefaults() {
    setLoading(true);
    setLoadError('');
    const res = await getOrderUpdateDefaultsAction(orderId, actorRole);
    if (!res.success) {
      setLoadError(res.error);
      setLoading(false);
      return;
    }
    setOrder(res.order);
    setHistory(res.history || []);
    setLedger(res.ledgerAttempts || []);
    setFields({
      paymentMethod: res.order.paymentMethodCode === 'SEPA_IBAN' ? 'SEPA Bank Transfer' : res.order.paymentMethodCode,
      bankName: res.bankDefaults?.bankName || '',
      accountName: res.bankDefaults?.accountName || '',
      iban: res.bankDefaults?.iban || '',
      bicSwift: res.bankDefaults?.bicSwift || '',
      paymentReference: res.order.paymentReference || res.order.orderNumber,
      carrierId: 'dhl',
      carrierName: res.order.carrierName || 'DHL Express / Paket',
      trackingNumber: res.order.trackingNumber || '',
      trackingUrl: OrderUpdateEmailService.buildCarrierTrackingUrl('dhl', res.order.trackingNumber || ''),
      includedItemSkus: res.order.items.map((i) => i.sku),
      responseMethod: 'reply',
    });
    setLoading(false);
  }

  useEffect(() => {
    loadDefaults();
  }, [orderId, actorRole]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const invalidatePreview = () => {
    setPreviewData(null);
    setStatusBanner(null);
  };

  const selectType = (nextType: OrderUpdateType) => {
    setType(nextType);
    setSubtype(SUBTYPE_MAP[nextType][0].id);
    if (order) {
      setSubject(OrderUpdateEmailService.defaultSubject(nextType, order.orderNumber));
    }
    setLinkedStatus('');
    invalidatePreview();
    setStep(2);
  };

  const buildDraft = (): OrderUpdateDraftInput => ({
    updateId,
    orderId: order?.id || orderId,
    adminUserId: actorId,
    adminEmail,
    type,
    subtype,
    subject: subject.trim() || undefined,
    note: note.trim() || undefined,
    fields,
    attachments,
    linkedStatusChange: linkedStatus || null,
    copyToAdmin,
    confirmPaidOverride,
    confirmDuplicateSend,
  });

  const handlePreview = async () => {
    if (!order) return;
    setPreviewing(true);
    setStatusBanner(null);
    const res = await previewOrderUpdateEmailAction({
      actorRole,
      draft: buildDraft(),
    });
    setPreviewing(false);
    if (!res.success) {
      setStatusBanner({ kind: 'err', text: res.error });
      return;
    }
    setPreviewData({
      previewId: res.previewId,
      subject: res.subject,
      html: res.html,
      text: res.text,
      recipient: res.recipient,
      warnings: res.warnings,
    });
    setSubject(res.subject);
    setStep(3);
  };

  const handleSendTest = async () => {
    if (!order || testing) return;
    setTesting(true);
    setStatusBanner(null);
    const res = await sendTestOrderUpdateEmailAction({ actorRole, draft: buildDraft() });
    setTesting(false);
    setStatusBanner({
      kind: res.success ? 'ok' : 'err',
      text: res.success ? res.message : res.error,
    });
  };

  const handleSendConfirmed = async () => {
    if (!order || !previewData || sending) return;
    if (type === 'payment' && !confirmBankChecked) {
      setStatusBanner({ kind: 'err', text: 'Please confirm that you checked the account details.' });
      return;
    }
    setSending(true);
    setStatusBanner(null);
    const res = await sendOrderUpdateEmailAction({
      actorRole,
      previewId: previewData.previewId,
      draft: buildDraft(),
    });
    setSending(false);
    if (!res.success) {
      setStatusBanner({ kind: 'err', text: res.error });
      return;
    }
    setStatusBanner({
      kind: 'ok',
      text: `Update email sent to ${previewData.recipient}${res.adminCopySent ? ' (admin copy sent)' : ''}.`,
    });
    setUpdateId(makeClientUuid());
    setPreviewData(null);
    await loadDefaults();
    onOrderUpdated?.();
    setActiveView('timeline');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const file of files) {
      if (file.size > ORDER_UPDATE_LIMITS.maxFileSizeBytes) {
        setStatusBanner({ kind: 'err', text: `${file.name} exceeds 5 MB limit.` });
        continue;
      }
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const base64 = btoa(bin);
      setAttachments((prev) => [
        ...prev,
        {
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          base64Content: base64,
          sizeBytes: file.size,
        },
      ]);
      invalidatePreview();
    }
    e.target.value = '';
  };

  const handleAttachOrderPdf = async () => {
    if (!order || attachingPdf) return;
    setAttachingPdf(true);
    const res = await generateOrderAttachmentPdfAction(order.id, actorRole);
    setAttachingPdf(false);
    if (!res.success) {
      setStatusBanner({ kind: 'err', text: res.error });
      return;
    }
    setAttachments((prev) => [...prev.filter((a) => a.filename !== res.attachment.filename), res.attachment]);
    invalidatePreview();
  };

  const sensibleNextStatuses: OrderStatus[] =
    type === 'tracking'
      ? ['SHIPPED', 'DELIVERED']
      : type === 'payment' && subtype === 'payment_received'
        ? ['PAYMENT_VERIFIED']
        : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-update-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full border border-[#E5E3DD] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E3DD] bg-[#FAF9F5] flex items-center justify-between gap-4">
          <div>
            <h2 id="order-update-modal-title" className="font-serif text-lg sm:text-xl font-bold text-[#121212]">
              Customer Update &amp; Communications
            </h2>
            {order && (
              <p className="text-xs text-[#5C5852] font-mono">
                {order.orderNumber} &middot; {order.status} &middot; {order.guestEmail || 'No email'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('compose')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeView === 'compose' ? 'bg-[#4A5D4E] text-white' : 'border border-[#E5E3DD] text-[#121212]'
              }`}
            >
              Compose Update
            </button>
            <button
              type="button"
              onClick={() => setActiveView('timeline')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeView === 'timeline' ? 'bg-[#4A5D4E] text-white' : 'border border-[#E5E3DD] text-[#121212]'
              }`}
            >
              Timeline ({history.length + ledger.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-[#5C5852] hover:text-[#121212] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {loading ? (
            <p className="text-sm text-[#5C5852]">Loading order details...</p>
          ) : loadError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">{loadError}</div>
          ) : !order ? null : activeView === 'timeline' ? (
            <div className="space-y-3">
              {history.length === 0 && ledger.length === 0 ? (
                <p className="text-sm text-[#5C5852]">No emails logged for this order yet.</p>
              ) : (
                <>
                  {history.map((u) => (
                    <div key={u.id} className="rounded-xl border border-[#E5E3DD] bg-[#FBFBF9] p-4 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#121212]">{u.subject}</span>
                        <span className="rounded-full bg-[#F0F4F1] text-[#4A5D4E] px-2.5 py-0.5 font-mono font-bold uppercase text-[10px]">
                          {u.status}
                        </span>
                      </div>
                      <p className="text-[#5C5852]">
                        Type: <span className="font-mono">{u.type}/{u.subtype}</span> &middot; By {u.adminRole} ({u.adminUserId}) &middot;{' '}
                        {new Date(u.createdAt).toLocaleString()}
                      </p>
                      {u.linkedStatusChange && (
                        <p className="text-[#4A5D4E] font-medium">Linked status transition: {u.linkedStatusChange}</p>
                      )}
                      {u.lastError && <p className="text-rose-700">Error: {u.lastError}</p>}
                    </div>
                  ))}
                  {ledger.map((a) => (
                    <div key={a.eventId} className="rounded-xl border border-[#E5E3DD] bg-white p-3 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#121212]">{a.template}</p>
                        <p className="text-[#5C5852]">
                          {a.provider} &middot; {new Date(a.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 font-mono text-[10px] font-bold">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {statusBanner && (
                <div
                  role={statusBanner.kind === 'err' ? 'alert' : 'status'}
                  className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
                    statusBanner.kind === 'err'
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {statusBanner.kind === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                  <span>{statusBanner.text}</span>
                </div>
              )}

              {/* Stepper */}
              <div className="flex items-center gap-2 text-xs">
                {[
                  { n: 1, label: '1. Choose Type' },
                  { n: 2, label: '2. Edit Details' },
                  { n: 3, label: '3. Preview & Send' },
                ].map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => {
                      if (s.n === 1 || (s.n === 2 && type) || (s.n === 3 && previewData)) {
                        setStep(s.n as 1 | 2 | 3);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${
                      step === s.n ? 'bg-[#121212] text-white' : 'bg-[#F3F1EC] text-[#5C5852]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {step === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: 'payment' as OrderUpdateType,
                      icon: CreditCard,
                      title: 'Payment details',
                      desc: 'Send SEPA/bank instructions, payment reminder, link, or payment receipt.',
                    },
                    {
                      id: 'tracking' as OrderUpdateType,
                      icon: Truck,
                      title: 'Tracking & delivery details',
                      desc: 'Send carrier, tracking URL, partial shipment items, pickup or delay info.',
                    },
                    {
                      id: 'message' as OrderUpdateType,
                      icon: MessageSquare,
                      title: 'Custom message',
                      desc: 'Formatted update for stock questions, substitutions, or goodwill notes.',
                    },
                    {
                      id: 'request' as OrderUpdateType,
                      icon: Clock,
                      title: 'Request info or confirmation',
                      desc: 'Ask customer to confirm address, phone, or flavour selection.',
                    },
                  ].map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => selectType(card.id)}
                      className="text-left rounded-xl border border-[#E5E3DD] hover:border-[#4A5D4E] bg-[#FBFBF9] p-4 space-y-2 transition cursor-pointer"
                    >
                      <card.icon className="w-5 h-5 text-[#4A5D4E]" />
                      <p className="font-serif font-bold text-base text-[#121212]">{card.title}</p>
                      <p className="text-xs text-[#5C5852]">{card.desc}</p>
                    </button>
                  ))}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4 text-xs">
                  {/* Locked server order snapshot */}
                  <div className="rounded-xl border border-[#E5E3DD] bg-[#F0F4F1] p-3 flex flex-wrap gap-4 justify-between">
                    <div>
                      <span className="font-bold text-[#121212]">Locked Order:</span>{' '}
                      <span className="font-mono">{order.orderNumber}</span>
                    </div>
                    <div>
                      <span className="font-bold text-[#121212]">Recipient:</span>{' '}
                      <span className="font-mono">{order.guestEmail}</span>
                    </div>
                    <div>
                      <span className="font-bold text-[#121212]">Total:</span>{' '}
                      <span className="font-mono">
                        {order.currency === 'GBP' ? '£' : '€'}
                        {(order.totalAmount / 100).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="block font-semibold text-[#121212]">
                      Subtype
                      <select
                        value={subtype}
                        onChange={(e) => {
                          setSubtype(e.target.value as OrderUpdateSubtype);
                          invalidatePreview();
                        }}
                        className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-xs bg-white"
                      >
                        {SUBTYPE_MAP[type].map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block font-semibold text-[#121212]">
                      Email Subject ({subject.length}/160)
                      <input
                        type="text"
                        maxLength={160}
                        value={subject}
                        onChange={(e) => {
                          setSubject(e.target.value);
                          invalidatePreview();
                        }}
                        className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-xs"
                      />
                    </label>
                  </div>

                  {/* Type-specific fields */}
                  {type === 'payment' && (
                    <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-[#E5E3DD] p-4">
                      <label className="block">
                        Payment Method
                        <input
                          type="text"
                          value={fields.paymentMethod || ''}
                          onChange={(e) => {
                            setFields({ ...fields, paymentMethod: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        Payment Reference
                        <input
                          type="text"
                          value={fields.paymentReference || ''}
                          onChange={(e) => {
                            setFields({ ...fields, paymentReference: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="block">
                        Bank Name
                        <input
                          type="text"
                          value={fields.bankName || ''}
                          onChange={(e) => {
                            setFields({ ...fields, bankName: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        Account Holder
                        <input
                          type="text"
                          value={fields.accountName || ''}
                          onChange={(e) => {
                            setFields({ ...fields, accountName: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        IBAN
                        <input
                          type="text"
                          value={fields.iban || ''}
                          onChange={(e) => {
                            setFields({ ...fields, iban: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="block">
                        BIC / SWIFT
                        <input
                          type="text"
                          value={fields.bicSwift || ''}
                          onChange={(e) => {
                            setFields({ ...fields, bicSwift: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="block">
                        Due Date (optional)
                        <input
                          type="text"
                          placeholder="e.g. 2026-12-30"
                          value={fields.dueDate || ''}
                          onChange={(e) => {
                            setFields({ ...fields, dueDate: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        Gateway Payment Link (HTTPS allowlist)
                        <input
                          type="url"
                          placeholder="https://checkout.stripe.com/..."
                          value={fields.paymentLinkUrl || ''}
                          onChange={(e) => {
                            setFields({ ...fields, paymentLinkUrl: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                  )}

                  {type === 'tracking' && (
                    <div className="space-y-3 rounded-xl border border-[#E5E3DD] p-4">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <label className="block">
                          Carrier
                          <select
                            value={fields.carrierId || 'dhl'}
                            onChange={(e) => {
                              const cid = e.target.value;
                              const carrier = CONFIGURED_CARRIERS.find((c) => c.id === cid);
                              const nextUrl = OrderUpdateEmailService.buildCarrierTrackingUrl(cid, fields.trackingNumber);
                              setFields({
                                ...fields,
                                carrierId: cid,
                                carrierName: carrier?.name || fields.carrierName,
                                trackingUrl: nextUrl || fields.trackingUrl,
                              });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 bg-white"
                          >
                            {CONFIGURED_CARRIERS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          Tracking Number
                          <input
                            type="text"
                            value={fields.trackingNumber || ''}
                            onChange={(e) => {
                              const tn = e.target.value;
                              const nextUrl = OrderUpdateEmailService.buildCarrierTrackingUrl(fields.carrierId, tn);
                              setFields({
                                ...fields,
                                trackingNumber: tn,
                                trackingUrl: nextUrl || fields.trackingUrl,
                              });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 font-mono"
                          />
                        </label>
                        <label className="block sm:col-span-2">
                          Tracking URL (HTTPS)
                          <input
                            type="url"
                            value={fields.trackingUrl || ''}
                            onChange={(e) => {
                              setFields({ ...fields, trackingUrl: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                        <label className="block">
                          Estimated Delivery Window
                          <input
                            type="text"
                            placeholder="e.g. 28–30 Dec 2026"
                            value={fields.estimatedDelivery || ''}
                            onChange={(e) => {
                              setFields({ ...fields, estimatedDelivery: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                        <label className="block">
                          Pickup / Delay Note (optional)
                          <input
                            type="text"
                            value={fields.delayReason || ''}
                            onChange={(e) => {
                              setFields({ ...fields, delayReason: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                      </div>
                      <div>
                        <p className="font-semibold text-[#121212] mb-1">Items included in this shipment (partial shipments supported):</p>
                        <div className="space-y-1">
                          {order.items.map((it) => {
                            const checked = (fields.includedItemSkus || []).includes(it.sku);
                            return (
                              <label key={it.sku} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const cur = new Set(fields.includedItemSkus || []);
                                    if (e.target.checked) cur.add(it.sku);
                                    else cur.delete(it.sku);
                                    setFields({ ...fields, includedItemSkus: Array.from(cur) });
                                    invalidatePreview();
                                  }}
                                />
                                <span>
                                  {it.productName} ({it.variantName}) &times; {it.quantity}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {type === 'message' && (
                    <div className="space-y-3 rounded-xl border border-[#E5E3DD] p-4">
                      <label className="block">
                        Email Headline
                        <input
                          type="text"
                          value={fields.headline || ''}
                          onChange={(e) => {
                            setFields({ ...fields, headline: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                      <label className="block">
                        Message Body (safe HTML subset: &lt;p&gt;, &lt;strong&gt;, &lt;em&gt;, &lt;ul&gt;, &lt;li&gt;, HTTPS &lt;a&gt;)
                        <textarea
                          rows={4}
                          value={fields.bodyHtml || ''}
                          onChange={(e) => {
                            setFields({ ...fields, bodyHtml: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <label className="block">
                          CTA Button Label (optional)
                          <input
                            type="text"
                            value={fields.ctaLabel || ''}
                            onChange={(e) => {
                              setFields({ ...fields, ctaLabel: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                        <label className="block">
                          CTA URL (HTTPS allowlist)
                          <input
                            type="url"
                            placeholder="https://fusionbars.eu/..."
                            value={fields.ctaUrl || ''}
                            onChange={(e) => {
                              setFields({ ...fields, ctaUrl: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {type === 'request' && (
                    <div className="space-y-3 rounded-xl border border-[#E5E3DD] p-4">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <label className="block">
                          Information Needed
                          <input
                            type="text"
                            placeholder="e.g. Delivery address confirmation / phone number"
                            value={fields.neededItem || ''}
                            onChange={(e) => {
                              setFields({ ...fields, neededItem: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                        <label className="block">
                          Response Deadline (optional)
                          <input
                            type="text"
                            placeholder="e.g. Within 48 hours"
                            value={fields.responseDeadline || ''}
                            onChange={(e) => {
                              setFields({ ...fields, responseDeadline: e.target.value });
                              invalidatePreview();
                            }}
                            className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                          />
                        </label>
                      </div>
                      <label className="block">
                        Question for Customer
                        <textarea
                          rows={3}
                          value={fields.questionText || ''}
                          onChange={(e) => {
                            setFields({ ...fields, questionText: e.target.value });
                            invalidatePreview();
                          }}
                          className="mt-1 w-full rounded border border-[#E5E3DD] px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                  )}

                  {/* Personal Note */}
                  <label className="block font-semibold text-[#121212]">
                    Personal Note (optional · {note.length}/{ORDER_UPDATE_LIMITS.maxNoteChars})
                    <textarea
                      rows={2}
                      maxLength={ORDER_UPDATE_LIMITS.maxNoteChars}
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        invalidatePreview();
                      }}
                      placeholder="Plain-text personal note included in the branded email..."
                      className="mt-1 w-full rounded-lg border border-[#E5E3DD] px-3 py-2 text-xs font-normal"
                    />
                  </label>

                  {/* Attachments */}
                  <div className="rounded-xl border border-[#E5E3DD] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#121212] inline-flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" /> Attachments (PDF, PNG, JPG · max 5 MB each)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAttachOrderPdf}
                          disabled={attachingPdf}
                          className="px-2.5 py-1 rounded border border-[#4A5D4E] text-[#4A5D4E] font-semibold hover:bg-[#F0F4F1] cursor-pointer"
                        >
                          <FileText className="w-3 h-3 inline mr-1" />
                          {attachingPdf ? 'Generating...' : 'Attach order PDF'}
                        </button>
                        <label className="px-2.5 py-1 rounded border border-[#E5E3DD] bg-white font-semibold cursor-pointer hover:bg-[#FAF9F5]">
                          Upload file
                          <input type="file" accept=".pdf,.png,.jpg,.jpeg" multiple onChange={handleFileUpload} className="hidden" />
                        </label>
                      </div>
                    </div>
                    {attachments.length > 0 && (
                      <ul className="space-y-1">
                        {attachments.map((att, idx) => (
                          <li key={`${att.filename}-${idx}`} className="flex items-center justify-between bg-[#FAF9F5] px-2.5 py-1 rounded">
                            <span>
                              {att.filename} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachments((prev) => prev.filter((_, i) => i !== idx));
                                invalidatePreview();
                              }}
                              className="text-rose-700 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Optional status link & admin copy */}
                  <div className="space-y-2 rounded-xl border border-[#E5E3DD] bg-[#FAF9F5] p-3">
                    {sensibleNextStatuses.length > 0 && (
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(linkedStatus)}
                          onChange={(e) => {
                            setLinkedStatus(e.target.checked ? sensibleNextStatuses[0] : '');
                            invalidatePreview();
                          }}
                        />
                        <span>
                          Also update order status to{' '}
                          <select
                            disabled={!linkedStatus}
                            value={linkedStatus || sensibleNextStatuses[0]}
                            onChange={(e) => {
                              setLinkedStatus(e.target.value as OrderStatus);
                              invalidatePreview();
                            }}
                            className="rounded border border-[#E5E3DD] px-2 py-0.5 bg-white font-mono"
                          >
                            {sensibleNextStatuses.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>{' '}
                          (sends only this email; automatic status email is suppressed)
                        </span>
                      </label>
                    )}
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={copyToAdmin}
                        onChange={(e) => {
                          setCopyToAdmin(e.target.checked);
                          invalidatePreview();
                        }}
                      />
                      <span>Send me a separate copy ([Copy] prefix to {adminEmail})</span>
                    </label>
                  </div>

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-4 py-2 rounded-lg border border-[#E5E3DD] font-semibold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handlePreview}
                      disabled={previewing}
                      className="px-5 py-2.5 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {previewing ? 'Rendering preview...' : 'Preview Branded Email'}
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && previewData && (
                <div className="space-y-4 text-xs">
                  {previewData.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-1.5 text-amber-900">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" /> Business &amp; Anti-Fraud Checks
                      </p>
                      <ul className="list-disc pl-5 space-y-1">
                        {previewData.warnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                      {previewData.warnings.some((w) => w.includes('already')) && (
                        <div className="pt-1 space-y-1">
                          <label className="flex items-center gap-2 font-semibold">
                            <input
                              type="checkbox"
                              checked={confirmPaidOverride}
                              onChange={(e) => {
                                setConfirmPaidOverride(e.target.checked);
                                setConfirmDuplicateSend(e.target.checked);
                              }}
                            />
                            <span>Confirm override / resend</span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('desktop')}
                        className={`px-2.5 py-1 rounded border font-semibold cursor-pointer inline-flex items-center gap-1 ${
                          previewTab === 'desktop' ? 'bg-[#121212] text-white border-[#121212]' : 'border-[#E5E3DD]'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" /> Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('mobile')}
                        className={`px-2.5 py-1 rounded border font-semibold cursor-pointer inline-flex items-center gap-1 ${
                          previewTab === 'mobile' ? 'bg-[#121212] text-white border-[#121212]' : 'border-[#E5E3DD]'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" /> Mobile (320px)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('text')}
                        className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                          previewTab === 'text' ? 'bg-[#121212] text-white border-[#121212]' : 'border-[#E5E3DD]'
                        }`}
                      >
                        Plain Text
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleSendTest}
                      disabled={testing}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E3DD] hover:bg-[#FAF9F5] font-semibold cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 inline mr-1" />
                      {testing ? 'Sending test...' : 'Send test to me'}
                    </button>
                  </div>

                  {previewTab === 'text' ? (
                    <pre className="rounded-xl border border-[#E5E3DD] bg-[#FAF9F5] p-4 text-xs whitespace-pre-wrap max-h-80 overflow-y-auto font-mono">
                      {previewData.text}
                    </pre>
                  ) : (
                    <div className="rounded-xl border border-[#E5E3DD] bg-[#E5E3DD] p-3 flex justify-center">
                      <iframe
                        title="Email preview"
                        srcDoc={previewData.html}
                        sandbox=""
                        className={`bg-white rounded-lg border-0 h-96 transition-all ${
                          previewTab === 'mobile' ? 'w-[320px]' : 'w-full'
                        }`}
                      />
                    </div>
                  )}

                  {type === 'payment' && (
                    <label className="flex items-center gap-2 font-semibold text-[#121212]">
                      <input
                        type="checkbox"
                        checked={confirmBankChecked}
                        onChange={(e) => setConfirmBankChecked(e.target.checked)}
                      />
                      <span>I have checked the account details are correct.</span>
                    </label>
                  )}

                  <div className="rounded-xl border border-[#4A5D4E]/30 bg-[#F0F4F1] p-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="font-semibold text-[#121212]">
                      Send this {type} email to <span className="font-mono">{previewData.recipient}</span> for order{' '}
                      <span className="font-mono">{order.orderNumber}</span>?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="px-3 py-2 rounded-lg border border-[#E5E3DD] bg-white font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={handleSendConfirmed}
                        disabled={sending}
                        className="px-4 py-2 rounded-lg bg-[#4A5D4E] hover:bg-[#3B4A3E] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sending ? 'Sending...' : 'Confirm & Send Update'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
