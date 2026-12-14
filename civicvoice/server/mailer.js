import nodemailer from 'nodemailer';

let transporter;
export async function notify(to, subject, text) {
  if (!to) return;
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return console.log('[email skipped: not configured]', subject);
  transporter ??= nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } });
  try {
    await transporter.sendMail({ from: `CivicVoice <${process.env.EMAIL_USER}>`, to, subject, text });
    console.log('Email sent to', to);
  } catch (e) {
    console.log('Email failed:', e.message);
  }
}
