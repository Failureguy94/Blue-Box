/**
 * Detects attempts to share contact details in free text that partners can
 * see (bio, study goal, plan subjects). Blue-Box is anonymous until a mutual
 * reveal, so phone numbers, emails, links, @handles and "find me on <app>"
 * are not allowed. Ordinary study text ("GATE CSE 2027, 6 hrs/day",
 * "Ch 1-10", "2026-2027 batch") must pass.
 */

export type ContactKind = 'phone' | 'email' | 'link' | 'handle' | 'app';

const EMAIL =
  /[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9-]+(\.|\s*\(dot\)\s*)[a-z]{2,}/i;
const URL =
  /\b(https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(com|in|me|io|net|org|co|gg|ly|app|link|xyz)\b/i;
const HANDLE = /(^|[\s(:,])@[a-z0-9_.]{2,}/i;
// A number with 10+ digits, optionally separated by spaces, dots, dashes or
// brackets (Indian mobiles, with or without +91 / 0), or +<country> numbers.
const PHONE_RUN = /\+?\d[\d\s().-]{6,}\d/g;
const INTL = /\+\d{1,3}[\s.-]?\d{7,}/;
// Masked numbers like 98xxxxxxx0 or 98****1234.
const MASKED = /\b\d[\dx*]{8,12}\b/i;
const APPS =
  /\b(insta(gram)?|ig|snap(chat)?|telegram|tg|whats\s?app|wa|discord|signal|kik|facebook|fb|twitter|linkedin)\b/i;
// Phrases that turn an app name into "contact me there".
const CONTACT_CUE =
  /\b(dm|dms|add me|hmu|ping me|msg me|message me|text me|reach me|find me|follow me|my id|id\s*[:-]|me on|me at|handle|username|user\s*name)\b|[:=]\s*\S+/i;

// "whatsapp me", "snap me"
const APP_ME = new RegExp(`${APPS.source}\\s+me\\b`, 'i');

export function findContactInfo(text: string): ContactKind | null {
  if (!text) return null;
  if (EMAIL.test(text)) return 'email';
  if (URL.test(text)) return 'link';
  if (HANDLE.test(text)) return 'handle';
  if (INTL.test(text)) return 'phone';
  for (const run of text.match(PHONE_RUN) ?? []) {
    if (run.replace(/\D/g, '').length >= 10) return 'phone';
  }
  const masked = text.match(MASKED)?.[0];
  if (masked && /[x*]/i.test(masked) && /\d.*\d/.test(masked)) return 'phone';
  if (APPS.test(text) && (CONTACT_CUE.test(text) || APP_ME.test(text))) {
    return 'app';
  }
  return null;
}

export const CONTACT_INFO_MESSAGE =
  "can't include contact details (phone numbers, emails, links, @handles or other apps). Blue-Box stays anonymous until you both choose to reveal.";
