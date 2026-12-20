import { createHmac, randomInt } from 'node:crypto';
import { config } from '../config.js';
import { col } from './db.js';
import { HttpError, bad } from './http.js';
import { sendCodeEmail, emailEnabled } from './mailer.js';

const COOLDOWN = 60e3;
const EXPIRY = 10 * 60e3;
const MAX_ATTEMPTS = 5;
const hash = (code) => createHmac('sha256', config.sessionSecret).update(code).digest('hex');

/** Create and email a one-time 6-digit code. Returns `dev_code` only when email is not configured outside production. */
export async function issueChallenge(type, email, purpose, payload) {
  const id = `${type}:${email}`;
  const existing = await col('auth_challenges').findOne({ _id: id });
  if (existing?.last_sent_at && Date.now() - existing.last_sent_at.getTime() < COOLDOWN) {
    throw new HttpError(429, 'A code was sent a moment ago. Check your inbox or wait a minute before requesting another.');
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await col('auth_challenges').updateOne(
    { _id: id },
    { $set: { type, email, code_hash: hash(code), attempts: 0, last_sent_at: new Date(), expires_at: new Date(Date.now() + EXPIRY), ...(payload ? { payload } : {}) } },
    { upsert: true },
  );
  try {
    await sendCodeEmail(email, code, purpose);
  } catch (err) {
    console.error('[mail] send failed:', err.message);
    await col('auth_challenges').deleteOne({ _id: id });
    throw new HttpError(503, 'We could not send the email. Please try again shortly.');
  }
  return !config.isProd && !emailEnabled ? { dev_code: code } : {};
}

export async function getChallenge(type, email) {
  return col('auth_challenges').findOne({ _id: `${type}:${email}`, expires_at: { $gt: new Date() } });
}

/** Validate a code and consume it. Throws on failure. */
export async function consumeChallenge(type, email, code) {
  const id = `${type}:${email}`;
  const ch = await getChallenge(type, email);
  if (!ch) throw bad('This code has expired. Request a new one.');
  if (ch.attempts >= MAX_ATTEMPTS) {
    await col('auth_challenges').deleteOne({ _id: id });
    throw bad('Too many incorrect attempts. Request a new code.');
  }
  if (hash(String(code).trim()) !== ch.code_hash) {
    await col('auth_challenges').updateOne({ _id: id }, { $inc: { attempts: 1 } });
    throw bad('That code is not correct.');
  }
  await col('auth_challenges').deleteOne({ _id: id });
  return ch;
}
