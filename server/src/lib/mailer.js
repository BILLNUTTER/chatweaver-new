import nodemailer from 'nodemailer';
import { config } from '../config.js';

const { host, port, user, pass, from, secure } = config.smtp;
const transporter = host && user && pass
  ? nodemailer.createTransport({ host, port, secure, auth: { user, pass }, pool: true, connectionTimeout: 8000, socketTimeout: 15000 })
  : null;

export const emailEnabled = Boolean(transporter);

const COPY = {
  registration: ['Verify your email', 'Welcome to ChatWeaver. Enter this code to finish creating your account.'],
  reset: ['Reset your password', 'We received a request to reset your password. Enter this code to continue.'],
  delete: ['Confirm account deletion', 'Enter this code to permanently delete your ChatWeaver account.'],
};

export async function sendCodeEmail(to, code, purpose) {
  if (!transporter) {
    console.log(`[mail disabled] ${purpose} code for ${to}: ${code}`);
    return;
  }
  const [heading, intro] = COPY[purpose] || COPY.registration;
  const html = `<div style="font-family:Arial,sans-serif;max-width:460px;margin:auto;border:1px solid #e2eae8;border-radius:12px;overflow:hidden">
    <div style="background:#0c3b36;color:#fff;padding:20px 24px;font-size:18px;font-weight:700">ChatWeaver</div>
    <div style="padding:24px;color:#10231f"><h2 style="margin:0 0 12px">${heading}</h2><p style="line-height:1.6">${intro}</p>
    <p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#0f766e;text-align:center;background:#f0f5f4;padding:16px;border-radius:10px">${code}</p>
    <p style="color:#6b8480;font-size:13px">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div></div>`;
  await transporter.sendMail({
    from: from || `ChatWeaver <${user}>`,
    to,
    subject: `${heading} - ChatWeaver`,
    text: `${intro}\n\nYour code: ${code}\n\nIt expires in 10 minutes.`,
    html,
  });
}
