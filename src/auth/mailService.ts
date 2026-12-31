import type { RandomClassBoxId } from '../sim/classBoxCatalog';
import { getSupabaseClient } from './supabaseClient';
import { parseMailAttachments, type MailAttachment, type MailCategory } from '../sim/mail';

export interface InboxMail {
  id: string;
  category: MailCategory;
  title: string;
  body: string;
  attachments: MailAttachment[];
  send_at: string;
  expires_at: string | null;
  read_at: string | null;
  claimed_at: string | null;
  credited: boolean;
}

export type SentMail = Pick<InboxMail, 'id' | 'category' | 'title' | 'body' | 'attachments' | 'send_at' | 'expires_at'> & {
  audience: 'targeted' | 'broadcast';
  include_future: boolean;
  recalled: boolean;
  claim_count: number;
};

export interface MailDraft {
  category: MailCategory;
  title: string;
  body: string;
  attachments: MailAttachment[];
  audience: 'broadcast' | 'targeted';
  recipients: string[];
  sendAt: string | null;
  expiresAt: string | null;
  includeFuture: boolean;
}

type MailResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function mailRpc<T>(name: string, args?: Record<string, unknown>): Promise<MailResult<T>> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Mail service is unavailable.' };
  try {
    const { data, error } = await client.rpc(name, args);
    return error ? { ok: false, error: error.message } : { ok: true, data };
  } catch {
    return { ok: false, error: 'Could not reach the mail service.' };
  }
}

export async function rollRandomClassBox(boxId: RandomClassBoxId, openingNumber: number) {
  return mailRpc<string>('open_random_class_box', { p_box_id: boxId, p_opening_number: openingNumber });
}

export const fetchInbox = () => mailRpc<InboxMail[]>('list_mail');
export const markMailRead = (id: string) => mailRpc<null>('read_mail', { p_mail_id: id });
export const deleteReadMail = () => mailRpc<number>('delete_read_mail');

export async function claimMail(id: string): Promise<MailResult<{
  attachments: MailAttachment[];
  claimed_at: string;
  credited: boolean;
}>> {
  const result = await mailRpc<{ attachments: unknown; claimed_at: string; credited: boolean }>('claim_mail', { p_mail_id: id });
  if (!result.ok) return result;
  const attachments = parseMailAttachments(result.data?.attachments);
  if (!attachments?.length) return { ok: false, error: 'The mail service returned an invalid reward.' };
  return { ok: true, data: { ...result.data, attachments } };
}

export const fetchMailAdminRole = () => mailRpc<string | null>('admin_mail_role');
export const fetchSentMail = () => mailRpc<SentMail[]>('admin_list_mail');
export const recallMail = (id: string) => mailRpc<null>('admin_recall_mail', { p_mail_id: id });

export type GiftCodeOutcome = 'redeemed' | 'already-redeemed' | 'expired' | 'inactive' | 'invalid' | 'sign-in';

export interface GiftCode {
  code: string;
  attachments: MailAttachment[];
  expires_at: string;
  deactivated_at: string | null;
  redemption_count: number;
}

export const redeemGiftCode = (code: string) => mailRpc<GiftCodeOutcome>('redeem_gift_code', { p_code: code });
export const fetchGiftCodes = () => mailRpc<GiftCode[]>('admin_list_gift_codes');
export const deactivateGiftCode = (code: string) => mailRpc<null>('admin_deactivate_gift_code', { p_code: code });

export function publishGiftCode(code: string, attachments: MailAttachment[], expiresAt: string) {
  return mailRpc<null>('admin_publish_gift_code', {
    p_code: code,
    p_attachments: attachments,
    p_expires_at: expiresAt,
  });
}

export function sendMail(draft: MailDraft, identifiers: string[]) {
  return mailRpc<string>('admin_send_mail', {
    p_category: draft.category,
    p_title: draft.title,
    p_body: draft.body,
    p_attachments: draft.attachments,
    p_audience: draft.audience,
    p_recipients: draft.recipients,
    p_identifiers: identifiers,
    p_send_at: draft.sendAt,
    p_expires_at: draft.expiresAt,
    p_include_future: draft.includeFuture,
  });
}
