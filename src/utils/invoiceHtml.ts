import type { Invoice } from "../data/types";

function money(n: number) {
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function esc(s: any) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildInvoiceHtml(inv: Invoice) {
  const lines = (inv.lines ?? [])
    .filter((l) => (l?.label ?? "").trim() || Number(l?.amount ?? 0) !== 0)
    .map(
      (l) => `
      <tr>
        <td class="desc">${esc(l.label)}</td>
        <td class="amt">${money(Number(l.amount ?? 0))}</td>
      </tr>
    `
    )
    .join("");

  const paidBadge =
    inv.status === "paid"
      ? `<span class="badge paid">PAID</span>`
      : `<span class="badge unpaid">UNPAID</span>`;

  const created = inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : "";
  const paidAt = inv.paidAt ? new Date(inv.paidAt).toLocaleDateString() : "";

  return `
  <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Arial, sans-serif; color:#111; }
        .page { padding: 24px; }
        .row { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; }
        .h1 { font-size: 20px; font-weight: 800; margin: 0; }
        .muted { color:#555; font-size: 12px; margin-top: 4px; }
        .box { border: 1px solid #ddd; border-radius: 12px; padding: 14px; }
        .badge { display:inline-block; padding: 6px 10px; border-radius: 999px; font-weight: 800; font-size: 12px; }
        .paid { background:#e9f7ee; color:#137333; border:1px solid #b7e1c2; }
        .unpaid { background:#fff4e5; color:#8a4b00; border:1px solid #ffd8a8; }
        table { width:100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border-bottom: 1px solid #eee; padding: 10px 0; font-size: 13px; }
        th { text-align:left; font-size: 12px; color:#555; }
        .amt { text-align:right; white-space:nowrap; }
        .desc { padding-right: 12px; }
        .totals { margin-top: 10px; }
        .totals .line { display:flex; justify-content:space-between; padding: 4px 0; font-size: 13px; }
        .totals .grand { font-weight: 900; font-size: 14px; padding-top: 8px; border-top: 1px solid #eee; margin-top: 8px; }
        .sig { margin-top: 18px; }
        .sigline { margin-top: 22px; border-top: 1px solid #111; padding-top: 6px; font-size: 12px; }
        .smallgrid { display:grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
        .label { font-size: 11px; color:#555; font-weight: 700; }
        .value { font-size: 13px; font-weight: 700; margin-top: 4px; }
      </style>
    </head>
    <body>
      <div class="page">
        <div class="row">
          <div>
            <p class="h1">${esc(inv.businessName || "TaskLab Home & Office Services")}</p>
            <p class="muted">${esc(inv.legalName || "JMB Solutions LLC")}</p>
            <p class="muted">Invoice</p>
          </div>
          <div style="text-align:right;">
            ${paidBadge}
            <div class="muted" style="margin-top:10px;">
              <div><b>Invoice ID:</b> ${esc(inv.id)}</div>
              <div><b>Date:</b> ${esc(created)}</div>
              ${inv.status === "paid" ? `<div><b>Paid:</b> ${esc(paidAt)}</div>` : ""}
            </div>
          </div>
        </div>

        <div class="smallgrid">
          <div class="box">
            <div class="label">Bill To</div>
            <div class="value">${esc(inv.customerName || "—")}</div>
          </div>
          <div class="box">
            <div class="label">Work Order</div>
            <div class="value">${esc(inv.title || "Invoice")}</div>
          </div>
        </div>

        <div class="box" style="margin-top:12px;">
          <div class="label">Description of Work</div>
          <div class="value" style="font-weight:600;">${esc(inv.description || "—")}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th class="amt">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${lines || `<tr><td class="desc">—</td><td class="amt">${money(0)}</td></tr>`}
          </tbody>
        </table>

        <div class="totals">
          <div class="line"><span>Subtotal</span><span>${money(inv.subtotal)}</span></div>
          <div class="line"><span>Sales Tax (${Math.round((inv.taxRate ?? 0) * 100)}%)</span><span>${money(inv.tax)}</span></div>
          <div class="line grand"><span>Total</span><span>${money(inv.total)}</span></div>
        </div>

        <div class="sig">
          <div class="smallgrid">
            <div>
              <div class="sigline">Customer Signature</div>
            </div>
            <div>
              <div class="sigline">Provider Signature</div>
            </div>
          </div>
          <div class="smallgrid">
            <div>
              <div class="sigline">Date</div>
            </div>
            <div>
              <div class="sigline">Date</div>
            </div>
          </div>
        </div>

        <p class="muted" style="margin-top:18px;">
          Thank you for choosing TaskLab Home & Office Services.
        </p>
      </div>
    </body>
  </html>
  `;
}
