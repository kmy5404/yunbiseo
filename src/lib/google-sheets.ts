import { google } from "googleapis";

function getAuth() {
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: privateKey,
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}

export async function getSheetRows(
  sheetName: string,
  range = "A:Z",
  spreadsheetId?: string
): Promise<string[][]> {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: spreadsheetId ?? process.env.GOOGLE_SHEET_ID,
    range: `${sheetName}!${range}`,
  });
  return (res.data.values as string[][]) ?? [];
}

export async function getSheetNames(): Promise<string[]> {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
  });
  return (meta.data.sheets ?? []).map((s) => s.properties?.title ?? "");
}

export function parseAmount(val: string | undefined): number {
  if (!val) return 0;
  return Number(val.replace(/,/g, "")) || 0;
}

export function parseDate(val: string | undefined): Date | null {
  if (!val || val.length < 8) return null;
  const y = parseInt(val.slice(0, 4));
  const m = parseInt(val.slice(4, 6)) - 1;
  const d = parseInt(val.slice(6, 8));
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return new Date(y, m, d);
}

export function getISOWeek(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  return (
    1 +
    Math.round(
      ((d.getTime() - week1.getTime()) / 86400000 -
        3 +
        ((week1.getDay() + 6) % 7)) /
        7
    )
  );
}

export function getISOWeekYear(date: Date): number {
  const d = new Date(date);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  return d.getFullYear();
}
