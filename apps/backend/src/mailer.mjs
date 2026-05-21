import nodemailer from 'nodemailer';

let transporterPromise = null;

async function buildTransporter() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, SMTP_SECURE } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    return nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: SMTP_SECURE === 'true',
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }

  const testAccount = await nodemailer.createTestAccount();
  console.log(`[mailer] Ethereal account: ${testAccount.user} / ${testAccount.pass}`);
  console.log(`[mailer] Inbox: https://ethereal.email/login (use the credentials above)`);

  return nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
}

function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = buildTransporter();
  }
  return transporterPromise;
}

export async function sendPreferenceConfirmation({ email, city }) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || '"ReactMeteo" <no-reply@reactmeteo.local>',
    to: email,
    subject: `Tu ciudad guardada: ${city}`,
    text: `Hemos guardado ${city} como tu ciudad preferida en ReactMeteo.`,
    html: `<p>Hemos guardado <strong>${city}</strong> como tu ciudad preferida en ReactMeteo.</p>`,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) console.log(`[mailer] Preview URL: ${previewUrl}`);
  return { messageId: info.messageId, previewUrl };
}
