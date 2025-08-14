// backend/server.js
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dayjs from 'dayjs';
import jwt from 'jsonwebtoken';
import { db, ensureSchema } from './src/db.js';
import { buildInvoicePdf } from './src/pdf.js';
import { COMPANY, AUTH } from './src/config.js';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

ensureSchema();

// PDF output folder
const pdfDir = 'C:\\Projects\\Outputs';
app.use('/invoices', express.static(pdfDir));
if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

// ----------------------
// Inline Auth Middleware
// ----------------------
function auth(req, res, next) {
  const hdr = req.headers.authorization || '';
  const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    jwt.verify(token, AUTH.jwtSecret);
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// ----------------------
// Auth API
// ----------------------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const ok = AUTH.users.find(u => u.username === username && u.password === password);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ sub: username }, AUTH.jwtSecret, { expiresIn: AUTH.tokenExpiry });
  res.json({ token });
});

// ----------------------
// Utilities
// ----------------------
function nextInvoiceNumber() {
  const row = db.prepare("SELECT number FROM invoices ORDER BY id DESC LIMIT 1").get();
  if (!row) return "INV-000001";
  const n = parseInt(row.number.replace(/\D/g, ''), 10) || 0;
  return `INV-${(n+1).toString().padStart(6, '0')}`;
}

function computeGSTSplit(amount, gstPercent, useIGST=false) {
  const tax = amount * (gstPercent/100);
  if (useIGST) {
    return { cgst: 0, sgst: 0, igst: tax };
  } else {
    const half = tax/2;
    return { cgst: half, sgst: half, igst: 0 };
  }
}

// ----------------------
// Search APIs
// ----------------------
app.get('/api/search/customers', auth, (req, res) => {
  const q = (req.query.q || '').trim();
  const rows = db.prepare(`
    SELECT id, name, phone, address, state_code
    FROM customers
    WHERE name LIKE ? OR phone LIKE ?
    ORDER BY name LIMIT 20
  `).all(`%${q}%`, `%${q}%`);
  res.json(rows);
});

app.get('/api/search/items', auth, (req, res) => {
  const q = (req.query.q || '').trim();
  const rows = db.prepare(`
    SELECT id, name, hsn_code, price, gst_percent, barcode
    FROM items
    WHERE name LIKE ? OR hsn_code LIKE ? OR barcode LIKE ?
    ORDER BY name LIMIT 20
  `).all(`%${q}%`, `%${q}%`, `%${q}%`);
  res.json(rows);
});

// ----------------------
// Create Invoice & PDF
// ----------------------
app.post('/api/invoices', auth, (req, res) => {
  try {
    const { customerId, items, date, invoiceDiscount = 0 } = req.body || {};
    if (!customerId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'customerId and items[] are required' });
    }

    const customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(customerId);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const useIGST = (String(customer.state_code||'') !== String(COMPANY.state_code||''));

    let subtotal = 0, discount_total = 0, tax_total = 0, total = 0;
    let cgst_total = 0, sgst_total = 0, igst_total = 0;
    const lineDetails = [];

    for (const line of items) {
      const it = db.prepare(`SELECT * FROM items WHERE id = ?`).get(line.itemId);
      if (!it) return res.status(404).json({ error: `Item not found: ${line.itemId}` });
      const qty = Number(line.qty) || 0;
      if (qty <= 0) return res.status(400).json({ error: 'Quantity must be > 0' });

      const unitPrice = ('price' in line && !isNaN(Number(line.price))) ? Number(line.price) : it.price;
      const discountPercent = Number(line.discountPercent || 0); 
      const gross = unitPrice * qty;
      const discountAmt = gross * (discountPercent/100);
      const amountAfterDisc = gross - discountAmt;

      const { cgst, sgst, igst } = computeGSTSplit(amountAfterDisc, it.gst_percent, useIGST);
      const lineTax = cgst + sgst + igst;
      const lineTotal = amountAfterDisc + lineTax;

      subtotal += gross;
      discount_total += discountAmt;
      tax_total += lineTax;
      total += lineTotal;
      cgst_total += cgst;
      sgst_total += sgst;
      igst_total += igst;

      lineDetails.push({
        item_id: it.id,
        item_name: it.name,
        hsn_code: it.hsn_code,
        unit_price: unitPrice,
        discount_percent: discountPercent,
        qty,
        gross, discountAmt,
        amountAfterDisc,
        gst_percent: it.gst_percent,
        cgst, sgst, igst,
        lineTotal
      });
    }

    const invDisc = Number(invoiceDiscount || 0);
    let grandTotal = total - invDisc;
    if (grandTotal < 0) grandTotal = 0;

    const invNumber = nextInvoiceNumber();
    const invDate = date || dayjs().format('YYYY-MM-DD');

    const insertInv = db.prepare(`
      INSERT INTO invoices 
      (number, customer_id, date, subtotal, discount_total, tax_total, total, invoice_discount, cgst_total, sgst_total, igst_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = insertInv.run(invNumber, customerId, invDate, subtotal, discount_total, tax_total, grandTotal, invDisc, cgst_total, sgst_total, igst_total);
    const invoiceId = result.lastInsertRowid;

    const insertLine = db.prepare(`
      INSERT INTO invoice_lines
      (invoice_id, item_id, quantity, unit_price, discount_percent, gross, discount_amount, amount_after_discount, gst_percent, cgst, sgst, igst, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((lines) => {
      for (const l of lines) {
        insertLine.run(invoiceId, l.item_id, l.qty, l.unit_price, l.discount_percent, l.gross, l.discountAmt, l.amountAfterDisc, l.gst_percent, l.cgst, l.sgst, l.igst, l.lineTotal);
      }
    });
    insertMany(lineDetails);

    // Build PDF
    const pdfPath = path.join(pdfDir, `${invNumber}.pdf`);
    buildInvoicePdf({
      invoice: {
        id: invoiceId,
        number: invNumber,
        date: invDate,
        customer,
        company: COMPANY,
        lines: lineDetails,
        subtotal,
        discount_total,
        tax_total,
        cgst_total, sgst_total, igst_total,
        invoice_discount: invDisc,
        total: grandTotal,
        useIGST
      }
    });

    res.json({ id: invoiceId, number: invNumber, pdfUrl: `/invoices/${invNumber}.pdf` });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error', detail: String(e) });
  }
});

// ----------------------
// Start server
// ----------------------
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
