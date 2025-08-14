// backend/src/pdf.js
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

function rupee(n) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
}

export function buildInvoicePdf({ invoice }) {
  // Default output folder
  const outputDir = 'C:\\Projects\\Outputs'; // Windows absolute path
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const filePath = path.join(outputDir, `invoice-${invoice.number}.pdf`);

  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  const { company } = invoice;

  // Header
  doc.fontSize(20).text('Supermart Invoice', { align: 'left' }).moveDown(0.2);
  doc.fontSize(10).text(company.name).text(company.address).text(`GSTIN: ${company.gstin}`).moveDown();

  // Invoice meta
  doc.fontSize(12).text(`Invoice: ${invoice.number}`).text(`Date: ${invoice.date}`).moveDown();

  // Customer
  const c = invoice.customer;
  doc.fontSize(12).text('Bill To:', { underline: true }).text(c.name).text(c.phone || '').text(c.address || '').moveDown();

  // Table header
  const startY = doc.y;
  doc.fontSize(11);
  doc.text('Item', 40, startY, { width: 160 })
     .text('HSN', 205, startY, { width: 50 })
     .text('Rate', 260, startY, { width: 60, align: 'right' })
     .text('Qty', 325, startY, { width: 40, align: 'right' })
     .text('Disc%', 370, startY, { width: 50, align: 'right' })
     .text('Amount', 425, startY, { width: 70, align: 'right' })
     .text('Tax', 500, startY, { width: 55, align: 'right' });

  doc.moveTo(40, startY + 14).lineTo(555, startY + 14).stroke();

  // Lines
  let y = startY + 20;
  invoice.lines.forEach((l) => {
    if (y > 720) { doc.addPage(); y = 60; }
    const amount = l.amountAfterDisc;
    const tax = l.cgst + l.sgst + l.igst;
    doc.text(l.item_name, 40, y, { width: 160 })
       .text(l.hsn_code || '-', 205, y, { width: 50 })
       .text(rupee(l.unit_price), 260, y, { width: 60, align: 'right' })
       .text(String(l.qty), 325, y, { width: 40, align: 'right' })
       .text(String(l.discount_percent), 370, y, { width: 50, align: 'right' })
       .text(rupee(amount), 425, y, { width: 70, align: 'right' })
       .text(rupee(tax), 500, y, { width: 55, align: 'right' });
    y += 18;
  });

  // Totals
  doc.moveTo(360, y + 4).lineTo(555, y + 4).stroke();
  y += 10;
  doc.text('Subtotal:', 400, y, { width: 100, align: 'right' })
     .text(rupee(invoice.subtotal), 510, y, { width: 80, align: 'right' });
  y += 16;
  doc.text('Discount:', 400, y, { width: 100, align: 'right' })
     .text(rupee(invoice.discount_total + (invoice.invoice_discount || 0)), 510, y, { width: 80, align: 'right' });
  y += 16;
  if (invoice.useIGST) {
    doc.text('IGST:', 400, y, { width: 100, align: 'right' })
       .text(rupee(invoice.igst_total), 510, y, { width: 80, align: 'right' });
    y += 16;
  } else {
    doc.text('CGST:', 400, y, { width: 100, align: 'right' })
       .text(rupee(invoice.cgst_total), 510, y, { width: 80, align: 'right' });
    y += 16;
    doc.text('SGST:', 400, y, { width: 100, align: 'right' })
       .text(rupee(invoice.sgst_total), 510, y, { width: 80, align: 'right' });
    y += 16;
  }
  doc.font('Helvetica-Bold')
     .text('Grand Total:', 400, y, { width: 100, align: 'right' })
     .text(rupee(invoice.total), 510, y, { width: 80, align: 'right' })
     .font('Helvetica');

  doc.moveDown(2);
  doc.fontSize(9).text('Thank you for shopping with us!', { align: 'center' });

  doc.end();

  return filePath;
}
