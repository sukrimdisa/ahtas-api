import { google } from "googleapis";

const hasGoogleConfig =
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
  process.env.GOOGLE_PRIVATE_KEY &&
  process.env.GOOGLE_SPREADSHEET_ID;

const auth = hasGoogleConfig
  ? new google.auth.JWT(
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      null,
      process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive"
      ]
    )
  : null;

export const sheets = auth ? google.sheets({ version: "v4", auth }) : null;

export async function backupBookingToSheet(booking) {
  if (!sheets) return;

  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID,
    range: "Bookings!A:Z",
    valueInputOption: "RAW",
    requestBody: {
      values: [[
        booking.bookingRef,
        booking.id,
        booking.customerId,
        booking.therapistId,
        booking.serviceId,
        booking.startDt,
        booking.endDt,
        booking.totalAmount,
        booking.therapistIncome,
        booking.status,
        booking.paymentStatus,
        booking.createdAt
      ]]
    }
  });
}
