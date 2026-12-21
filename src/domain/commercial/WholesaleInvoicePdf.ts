import zlib from 'zlib';
import QRCode from 'qrcode';
import { formatMoneyPlain, type ProformaInvoiceSnapshot } from './WholesaleInvoiceService';
import type { WholesaleInvoiceSettings } from './WholesalePricingService';

/**
 * Maps Unicode text into WinAnsi single-byte PDF string literals.
 * Supports Euro (€ -> 0x80), Pound (£ -> 0xA3), and common Latin-1 / typographic punctuation.
 */
function encodeWinAnsiPdfLiteral(input: string): string {
  const bytes: number[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 32;
    if (cp === 0x20ac) {
      bytes.push(0x80); // €
    } else if (cp === 0x2013 || cp === 0x2014) {
      bytes.push(0x96); // en-dash
    } else if (cp === 0x2018 || cp === 0x2019) {
      bytes.push(0x27);
    } else if (cp === 0x201c || cp === 0x201d) {
      bytes.push(0x22);
    } else if (cp === 0x2022) {
      bytes.push(0x95); // bullet
    } else if (cp >= 32 && cp <= 255 && cp !== 0x7f) {
      bytes.push(cp);
    } else {
      bytes.push(0x20);
    }
  }

  let out = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out += '\\' + String.fromCharCode(b);
    } else if (b < 32 || b >= 127) {
      out += '\\' + b.toString(8).padStart(3, '0');
    } else {
      out += String.fromCharCode(b);
    }
  }
  out += ')';
  return out;
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PageCanvas {
  ops: string[];
}

export class WholesaleInvoicePdf {
  static buildPdf(
    invoice: ProformaInvoiceSnapshot,
    settings?: Partial<WholesaleInvoiceSettings>
  ): Buffer {
    const isLetter = settings?.paperSize === 'LETTER';
    const pageW = isLetter ? 612 : 595.28; // A4 = 595.28 x 841.89 pt
    const pageH = isLetter ? 792 : 841.89;
    const marginX = 40;
    const contentW = pageW - marginX * 2;
    const showSku = settings?.showSku !== false;

    const pages: PageCanvas[] = [];
    let current: PageCanvas = { ops: [] };
    pages.push(current);
    let cursorY = pageH - 44;

    const newPage = () => {
      current = { ops: [] };
      pages.push(current);
      cursorY = pageH - 48;
    };

    const text = (x: number, y: number, str: string, size = 9, bold = false, rgb: [number, number, number] = [0.07, 0.07, 0.07]) => {
      current.ops.push(
        `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm ${encodeWinAnsiPdfLiteral(str)} Tj ET`
      );
    };

    const rect = (x: number, y: number, w: number, h: number, fillRgb: [number, number, number]) => {
      current.ops.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    };

    const hLine = (x1: number, x2: number, y: number, width = 0.6, rgb: [number, number, number] = [0.88, 0.87, 0.85]) => {
      current.ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG ${width} w ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
    };

    const drawTableHeader = () => {
      rect(marginX, cursorY - 16, contentW, 20, [0.94, 0.96, 0.95]);
      text(marginX + 6, cursorY - 10, '#', 8, true, [0.29, 0.36, 0.31]);
      text(marginX + 26, cursorY - 10, 'Product, Flavor & Size', 8, true, [0.29, 0.36, 0.31]);
      if (showSku) text(marginX + 225, cursorY - 10, 'SKU', 8, true, [0.29, 0.36, 0.31]);
      text(marginX + 322, cursorY - 10, 'Qty', 8, true, [0.29, 0.36, 0.31]);
      text(marginX + 360, cursorY - 10, 'Unit', 8, true, [0.29, 0.36, 0.31]);
      text(marginX + 412, cursorY - 10, 'Tier', 8, true, [0.29, 0.36, 0.31]);
      text(marginX + 472, cursorY - 10, 'Total', 8, true, [0.29, 0.36, 0.31]);
      cursorY -= 24;
    };

    // Header bar
    rect(0, pageH - 10, pageW, 10, [0.29, 0.36, 0.31]);
    text(marginX, cursorY, 'PROFORMA INVOICE', 18, true, [0.29, 0.36, 0.31]);
    text(marginX, cursorY - 16, `${invoice.seller.legalName} — Official Quote (Not a Receipt)`, 9, false, [0.36, 0.34, 0.32]);

    const rightColX = pageW - marginX - 185;
    text(rightColX, cursorY, `Invoice No: ${invoice.invoiceNumber}`, 9.5, true);
    text(rightColX, cursorY - 14, `Issued: ${invoice.issueDateIso.slice(0, 10)}`, 8.5, false, [0.36, 0.34, 0.32]);
    text(rightColX, cursorY - 26, `Valid Until: ${invoice.validUntilIso.slice(0, 10)}`, 8.5, true, [0.29, 0.36, 0.31]);
    text(rightColX, cursorY - 38, `Currency: ${invoice.currency}`, 8.5, false, [0.36, 0.34, 0.32]);

    cursorY -= 56;
    hLine(marginX, pageW - marginX, cursorY);
    cursorY -= 16;

    // Seller & Buyer Columns
    const leftTop = cursorY;
    text(marginX, leftTop, 'SELLER', 8, true, [0.29, 0.36, 0.31]);
    let sy = leftTop - 13;
    const sellerLines = [
      invoice.seller.legalName,
      invoice.seller.storeAddress,
      `UK Branch: ${invoice.seller.ukBranchAddress}`,
      `Email: ${invoice.seller.email} | ${invoice.seller.website}`,
      ...(invoice.seller.vatNumber ? [`VAT / Reg: ${invoice.seller.vatNumber}`] : []),
    ];
    for (const sLine of sellerLines) {
      for (const wrapped of wrapText(sLine, 46)) {
        text(marginX, sy, wrapped, 8, false, [0.25, 0.24, 0.23]);
        sy -= 11;
      }
    }

    const buyerX = marginX + 275;
    text(buyerX, leftTop, 'BUYER / QUOTE RECIPIENT', 8, true, [0.29, 0.36, 0.31]);
    let by = leftTop - 13;
    const buyerLines = [
      invoice.buyer.company || invoice.buyer.name || 'Wholesale Customer (Details optional)',
      ...(invoice.buyer.name && invoice.buyer.company ? [invoice.buyer.name] : []),
      ...(invoice.buyer.email ? [`Email: ${invoice.buyer.email}`] : []),
      ...(invoice.buyer.phone ? [`Phone: ${invoice.buyer.phone}`] : []),
      ...(invoice.buyer.address ? [`Ship to: ${invoice.buyer.address}`] : []),
      ...(invoice.buyer.taxId ? [`Tax / VAT ID: ${invoice.buyer.taxId}`] : []),
      ...(invoice.buyer.poNumber ? [`PO Ref: ${invoice.buyer.poNumber}`] : []),
    ];
    for (const bLine of buyerLines) {
      for (const wrapped of wrapText(bLine, 44)) {
        text(buyerX, by, wrapped, 8, false, [0.25, 0.24, 0.23]);
        by -= 11;
      }
    }

    cursorY = Math.min(sy, by) - 10;
    drawTableHeader();

    // Line items (handles 100+ lines with automatic page breaks + repeating header)
    for (const line of invoice.lines) {
      const nameWrapped = wrapText(`${line.name}`, 36);
      const attrText = `${line.flavor} | ${line.weightLabel} | ${line.availabilityLabel}`;
      const attrWrapped = wrapText(attrText, 40);
      const rowHeight = Math.max(26, (nameWrapped.length + attrWrapped.length) * 10 + 8);

      if (cursorY - rowHeight < 75) {
        newPage();
        drawTableHeader();
      }

      const rowTop = cursorY;
      text(marginX + 6, rowTop - 9, String(line.lineNumber), 8, false, [0.36, 0.34, 0.32]);
      let ny = rowTop - 9;
      for (const nw of nameWrapped) {
        text(marginX + 26, ny, nw, 8.5, true);
        ny -= 10;
      }
      for (const aw of attrWrapped) {
        text(marginX + 26, ny, aw, 7.5, false, [0.36, 0.34, 0.32]);
        ny -= 9.5;
      }

      if (showSku) {
        text(marginX + 225, rowTop - 9, line.sku.slice(0, 18), 7.5, false, [0.36, 0.34, 0.32]);
      }
      text(marginX + 322, rowTop - 9, String(line.quantity), 8.5, true);
      text(marginX + 360, rowTop - 9, formatMoneyPlain(line.unitPrice, invoice.currency), 8.5, false);
      const tierStr = line.discountPercent > 0 ? `${line.tierLabel} (-${line.discountPercent}%)` : line.tierLabel;
      text(marginX + 412, rowTop - 9, tierStr, 7.5, false, [0.29, 0.36, 0.31]);
      text(marginX + 472, rowTop - 9, formatMoneyPlain(line.lineTotal, invoice.currency), 8.5, true);

      cursorY -= rowHeight;
      hLine(marginX, pageW - marginX, cursorY + 3, 0.4);
    }

    // Totals & QR section (keep together on a page)
    if (cursorY < 215) {
      newPage();
    }

    cursorY -= 10;
    const totalsX = marginX + 275;
    rect(totalsX - 10, cursorY - 96, contentW - 265, 102, [0.98, 0.98, 0.97]);
    text(totalsX, cursorY - 12, `Total Units: ${invoice.totalUnits}`, 8.5, false, [0.36, 0.34, 0.32]);
    text(totalsX, cursorY - 26, 'Retail Value:', 8.5, false, [0.36, 0.34, 0.32]);
    text(totalsX + 150, cursorY - 26, formatMoneyPlain(invoice.retailSubtotal, invoice.currency), 8.5, false);

    text(totalsX, cursorY - 40, 'Wholesale Tier Savings:', 8.5, true, [0.29, 0.36, 0.31]);
    text(totalsX + 150, cursorY - 40, `-${formatMoneyPlain(invoice.wholesaleSavingsTotal, invoice.currency)}`, 8.5, true, [0.29, 0.36, 0.31]);

    text(totalsX, cursorY - 54, 'Merchandise Subtotal:', 8.5, false);
    text(totalsX + 150, cursorY - 54, formatMoneyPlain(invoice.subtotal, invoice.currency), 8.5, true);

    text(totalsX, cursorY - 68, 'Est. Standard Courier:', 8, false, [0.36, 0.34, 0.32]);
    text(totalsX + 150, cursorY - 68, formatMoneyPlain(invoice.shippingAmount, invoice.currency), 8, false);

    text(totalsX, cursorY - 82, 'Taxes:', 8, false, [0.36, 0.34, 0.32]);
    text(totalsX + 150, cursorY - 82, invoice.taxNote, 8, false, [0.36, 0.34, 0.32]);

    hLine(totalsX, pageW - marginX - 6, cursorY - 88, 0.8, [0.29, 0.36, 0.31]);
    text(totalsX, cursorY - 101, 'ESTIMATED GRAND TOTAL:', 9.5, true);
    text(totalsX + 150, cursorY - 101, formatMoneyPlain(invoice.grandTotal, invoice.currency), 10, true, [0.29, 0.36, 0.31]);

    // Vector QR code for Resume Link (left side alongside totals)
    try {
      const qr = QRCode.create(invoice.resumeUrl, { errorCorrectionLevel: 'M' });
      const modules = qr.modules;
      const size = modules.size;
      const qrPx = 72;
      const cell = qrPx / size;
      const qrX = marginX;
      const qrY = cursorY - 82;
      rect(qrX - 3, qrY - 3, qrPx + 6, qrPx + 6, [1, 1, 1]);
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (modules.get(r, c)) {
            const rx = qrX + c * cell;
            const ry = qrY + (size - 1 - r) * cell;
            rect(rx, ry, cell, cell, [0.07, 0.07, 0.07]);
          }
        }
      }
      text(marginX + 82, cursorY - 20, 'Resume & Checkout Online', 8.5, true, [0.29, 0.36, 0.31]);
      for (const [idx, uLine] of wrapText(invoice.resumeUrl, 40).slice(0, 4).entries()) {
        text(marginX + 82, cursorY - 33 - idx * 10, uLine, 7, false, [0.36, 0.34, 0.32]);
      }
    } catch {
      text(marginX, cursorY - 24, `Resume order: ${invoice.resumeUrl.slice(0, 62)}`, 7.5, false, [0.36, 0.34, 0.32]);
    }

    cursorY -= 122;
    text(marginX, cursorY, 'TERMS & NOTES', 8, true, [0.29, 0.36, 0.31]);
    cursorY -= 12;
    const allTerms = [
      ...invoice.terms,
      ...(invoice.seller.bankInstructions ? [`Payment instructions: ${invoice.seller.bankInstructions}`] : []),
      ...(invoice.buyer.notes ? [`Buyer note: ${invoice.buyer.notes}`] : []),
    ];
    for (const term of allTerms) {
      for (const wrapped of wrapText(`- ${term}`, 102)) {
        if (cursorY < 45) {
          newPage();
        }
        text(marginX, cursorY, wrapped, 7.5, false, [0.36, 0.34, 0.32]);
        cursorY -= 10;
      }
    }

    // Add page footers & page numbers
    const totalPages = pages.length;
    pages.forEach((p, idx) => {
      const footerY = 24;
      p.ops.push(
        `0.88 0.87 0.85 RG 0.5 w ${marginX} ${footerY + 10} m ${pageW - marginX} ${footerY + 10} l S`
      );
      p.ops.push(
        `BT /F1 7.5 Tf 0.45 0.43 0.40 rg 1 0 0 1 ${marginX} ${footerY} Tm ${encodeWinAnsiPdfLiteral(`${invoice.seller.legalName} | ${invoice.seller.email} | ${invoice.invoiceNumber}`)} Tj ET`
      );
      p.ops.push(
        `BT /F1 7.5 Tf 0.45 0.43 0.40 rg 1 0 0 1 ${(pageW - marginX - 55).toFixed(2)} ${footerY} Tm ${encodeWinAnsiPdfLiteral(`Page ${idx + 1} of ${totalPages}`)} Tj ET`
      );
    });

    // Assemble PDF 1.4 binary with FlateDecode streams
    const objects: Array<{ id: number; body: Buffer }> = [];
    const pageIds: number[] = [];
    let nextId = 5; // 1=Catalog, 2=Pages, 3=F1 Helvetica, 4=F2 Helvetica-Bold

    for (const p of pages) {
      const pageId = nextId++;
      const contentId = nextId++;
      pageIds.push(pageId);
      const streamRaw = Buffer.from(p.ops.join('\n'), 'latin1');
      const compressed = zlib.deflateSync(streamRaw);

      objects.push({
        id: pageId,
        body: Buffer.from(
          `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
          'latin1'
        ),
      });
      objects.push({
        id: contentId,
        body: Buffer.concat([
          Buffer.from(`${contentId} 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
          compressed,
          Buffer.from(`\nendstream\nendobj\n`, 'latin1'),
        ]),
      });
    }

    const baseObjects: Array<{ id: number; body: Buffer }> = [
      { id: 1, body: Buffer.from(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`, 'latin1') },
      { id: 2, body: Buffer.from(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`, 'latin1') },
      { id: 3, body: Buffer.from(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`, 'latin1') },
      { id: 4, body: Buffer.from(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`, 'latin1') },
      ...objects,
    ].sort((a, b) => a.id - b.id);

    const header = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1');
    const chunks: Buffer[] = [header];
    const offsets: number[] = [0];
    let pos = header.length;

    for (const obj of baseObjects) {
      offsets[obj.id] = pos;
      chunks.push(obj.body);
      pos += obj.body.length;
    }

    const xrefOffset = pos;
    let xref = `xref\n0 ${baseObjects.length + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= baseObjects.length; id += 1) {
      xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${baseObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(Buffer.from(xref + trailer, 'latin1'));

    return Buffer.concat(chunks);
  }
}
