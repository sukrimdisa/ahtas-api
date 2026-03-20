import nodemailer from "nodemailer";

const hasMailerConfig =
  process.env.MAIL_HOST &&
  process.env.MAIL_PORT &&
  process.env.MAIL_USER &&
  process.env.MAIL_PASS &&
  process.env.MAIL_FROM;

export const transporter = hasMailerConfig
  ? nodemailer.createTransport({
      host: process.env.MAIL_HOST,
      port: Number(process.env.MAIL_PORT),
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS
      }
    })
  : null;

export async function sendConfirmation(email, data) {
  if (!transporter || !email) return;

  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: "AHTAS Booking Confirmation",
    html: `
      <h2>Booking Confirmed</h2>
      <p>Ref: ${data.bookingRef}</p>
      <p>Service: ${data.service}</p>
      <p>Date: ${data.date}</p>
      <p>Therapist: ${data.therapist}</p>
      <p>Total: RM ${data.totalAmount}</p>
    `
  });
}
