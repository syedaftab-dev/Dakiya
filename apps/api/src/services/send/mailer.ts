import nodemailer from 'nodemailer';
import { config } from '../../config.js';

export interface TestSendInput {
  loggedInUserEmail: string;
  targetEmail: string;
  subject: string;
  body: string;
  founderName: string;
  startupName: string;
}

export interface TestSendResult {
  messageId: string;
  accepted: string[];
  mode: 'smtp' | 'mailpit' | 'ethereal_preview';
  previewUrl?: string;
}

export function assertSelfRecipientOnly(loggedInUserEmail: string, targetEmail: string): void {
  const a = loggedInUserEmail.trim().toLowerCase();
  const b = targetEmail.trim().toLowerCase();
  if (!a || a !== b) {
    throw new Error(
      'Forbidden: Dakiya only allows test-sending to your own signed-in email address. Real founders are never emailed.'
    );
  }
}

export async function sendTestEmailToSelf(input: TestSendInput): Promise<TestSendResult> {
  // Server-enforced invariant: targetEmail must match loggedInUserEmail
  assertSelfRecipientOnly(input.loggedInUserEmail, input.targetEmail);

  const safeSubject = `[Dakiya Test → ${input.founderName} @ ${input.startupName}] ${input.subject}`;
  const safeBody = [
    `--- Dakiya Test-Send (sent ONLY to your own inbox: ${input.loggedInUserEmail}) ---`,
    `Intended recipient (NOT emailed): ${input.founderName} (${input.startupName})`,
    '--------------------------------------------------------------------',
    '',
    input.body,
  ].join('\n');

  const smtpHost = process.env.SMTP_HOST ?? config.smtp.host;
  const smtpPort = Number(process.env.SMTP_PORT ?? config.smtp.port);
  const isLocalMailpit =
    (smtpHost === 'localhost' || smtpHost === '127.0.0.1') && smtpPort === 1025;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: config.smtp.secure,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    auth:
      config.smtp.user && config.smtp.pass
        ? { user: config.smtp.user, pass: config.smtp.pass }
        : undefined,
  });

  try {
    const info = await transporter.sendMail({
      from: config.smtp.from,
      to: input.loggedInUserEmail,
      subject: safeSubject,
      text: safeBody,
    });

    return {
      messageId: info.messageId,
      accepted: info.accepted.map(String),
      mode: isLocalMailpit ? 'mailpit' : 'smtp',
      previewUrl:
        (isLocalMailpit ? 'http://localhost:8025' : undefined) ||
        nodemailer.getTestMessageUrl(info) ||
        undefined,
    };
  } catch (err) {
    // If local Mailpit is not running, fall back to a free Ethereal test account in non-production
    if (config.smtp.host === 'localhost' && config.nodeEnv !== 'production') {
      try {
        const testAcct = await nodemailer.createTestAccount();
        const ethTransport = nodemailer.createTransport({
          host: testAcct.smtp.host,
          port: testAcct.smtp.port,
          secure: testAcct.smtp.secure,
          auth: { user: testAcct.user, pass: testAcct.pass },
        });
        const info = await ethTransport.sendMail({
          from: config.smtp.from,
          to: input.loggedInUserEmail,
          subject: safeSubject,
          text: safeBody,
        });
        return {
          messageId: info.messageId,
          accepted: info.accepted.map(String),
          mode: 'ethereal_preview',
          previewUrl: nodemailer.getTestMessageUrl(info) || undefined,
        };
      } catch {
        throw err;
      }
    }
    throw err;
  }
}
