import * as Print from 'expo-print';
import { ReceiptPopResponse } from '../../api/types';

function escapeHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function printReceiptPopPdf(pop: ReceiptPopResponse): Promise<void> {
  const issuedDate = pop.issuedAt ? new Date(pop.issuedAt).toLocaleString() : new Date().toLocaleString();
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 28px; color: #111827; }
          .header { border-bottom: 2px solid #DC2626; padding-bottom: 12px; margin-bottom: 18px; }
          .school { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; color: #111827; }
          .sub { font-size: 12px; color: #6B7280; margin-top: 4px; }
          .badge { display: inline-block; margin-top: 10px; background: #DCFCE7; color: #16A34A; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; }
          .amount { font-size: 28px; font-weight: 800; color: #111827; margin: 16px 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          td { padding: 9px 6px; border-bottom: 1px solid #E5E7EB; font-size: 13px; }
          td.label { color: #6B7280; width: 40%; }
          td.val { font-weight: 600; text-align: right; }
          .footer { margin-top: 24px; font-size: 11px; color: #6B7280; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="school">${escapeHtml(pop.schoolName.toUpperCase())}</div>
          <div class="sub">Official Digital Proof of Payment (POP) · ${escapeHtml(pop.termName)}</div>
          <div class="badge">VERIFIED · ${escapeHtml(pop.receiptNumber)}</div>
        </div>
        <div class="amount">${escapeHtml(pop.currency)} ${Number(pop.amount).toFixed(2)}</div>
        <table>
          <tr><td class="label">Student Name</td><td class="val">${escapeHtml(pop.studentFullName)}</td></tr>
          <tr><td class="label">Student ID</td><td class="val">${escapeHtml(pop.admissionNumber)}</td></tr>
          <tr><td class="label">Class / Form</td><td class="val">${escapeHtml(pop.className)}</td></tr>
          <tr><td class="label">Payment Method</td><td class="val">${escapeHtml(pop.paymentMethod)}</td></tr>
          <tr><td class="label">Channel / Bank</td><td class="val">${escapeHtml(pop.bankName || 'School Accounts Office')}</td></tr>
          <tr><td class="label">Reference</td><td class="val">${escapeHtml(pop.reference || pop.receiptNumber)}</td></tr>
          <tr><td class="label">Issued By</td><td class="val">${escapeHtml(pop.issuedByName)}</td></tr>
          <tr><td class="label">Date Issued</td><td class="val">${escapeHtml(issuedDate)}</td></tr>
        </table>
        ${pop.notes ? `<p style="margin-top:14px;font-size:12px;color:#374151;"><strong>Notes:</strong> ${escapeHtml(pop.notes)}</p>` : ''}
        <div class="footer">Friendship High School Accounts Office · USD and ZiG ledgers are maintained separately.</div>
      </body>
    </html>
  `;
  await Print.printAsync({ html });
}
