import { jsPDF } from 'jspdf';
import type { Order, StoreSettings } from '../types.ts';

function buildInvoiceDoc(order: Order, store?: Partial<StoreSettings>): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Blue top accent bar
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 12, 'F');

  // Store header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(store?.store_name || 'Pawan Karyana Store', 40, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  y += 16;
  doc.text(
    store?.address ||
      'Ashoka Garden Colony, Gali No. 9, Jat School Gate No. 4 Samne Wali Gali, Luminous Center ke Samne, Pawan Karyana Store, Kaithal, Haryana 136027',
    40,
    y
  );
  y += 14;
  doc.text(
    `Phone / WhatsApp: ${store?.phone || '9817041116'}  |  UPI: ${store?.upi_id || '9817041116@fam'}  |  GSTIN: ${store?.gstin || '06AABCP1234K1Z5'}`,
    40,
    y
  );

  // Invoice badge right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(29, 78, 216);
  doc.text('TAX INVOICE', pageWidth - 40, 48, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Invoice No: ${order.invoice_number}`, pageWidth - 40, 64, { align: 'right' });
  doc.text(`Order ID: ${order.order_number}`, pageWidth - 40, 78, { align: 'right' });
  doc.text(`Date: ${new Date(order.created_at).toLocaleString('en-IN')}`, pageWidth - 40, 92, { align: 'right' });

  y += 24;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, pageWidth - 40, y);
  y += 20;

  // Customer Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Billed & Delivered To:', 40, y);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment & Order Summary:', pageWidth / 2 + 20, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(order.customer_name, 40, y);
  const payMethodLabel = order.payment_method === 'UPI_DIRECT' ? 'FamPay UPI' : order.payment_method;
  doc.text(`Payment Method: ${payMethodLabel}`, pageWidth / 2 + 20, y);

  y += 14;
  doc.text(`Phone: +91 ${order.customer_phone}`, 40, y);
  doc.text(`Payment Status: ${order.payment_status}`, pageWidth / 2 + 20, y);

  y += 14;
  const addrLines = doc.splitTextToSize(
    `${order.delivery_address}${order.locality ? ', ' + order.locality : ''} - ${order.pincode}`,
    240
  );
  doc.text(addrLines, 40, y);
  doc.text(`Order Status: ${order.order_status}`, pageWidth / 2 + 20, y);

  if (order.razorpay_payment_id || order.upi_reference) {
    doc.text(
      `Ref ID: ${order.razorpay_payment_id || order.upi_reference}`,
      pageWidth / 2 + 20,
      y + 14
    );
  }

  y += Math.max(addrLines.length * 14, 28) + 8;

  const instrText = order.delivery_instructions || order.notes;
  if (instrText) {
    const instrLines = doc.splitTextToSize(`Instructions: ${instrText}`, pageWidth - 80);
    doc.setFontSize(9);
    doc.text(instrLines, 40, y);
    y += instrLines.length * 12 + 6;
  } else {
    y += 8;
  }

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(40, y, pageWidth - 80, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('#', 48, y + 16);
  doc.text('Item Description', 70, y + 16);
  doc.text('Pack', 275, y + 16);
  doc.text('Qty', 330, y + 16, { align: 'right' });
  doc.text('Rate', 395, y + 16, { align: 'right' });
  doc.text('GST', 445, y + 16, { align: 'right' });
  doc.text('Amount', pageWidth - 48, y + 16, { align: 'right' });

  y += 32;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  (order.items || []).forEach((item, idx) => {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    doc.setTextColor(30, 41, 59);
    doc.text(String(idx + 1), 48, y);
    const titleLines = doc.splitTextToSize(item.product_name, 195);
    doc.text(titleLines, 70, y);
    doc.text(item.weight_label, 275, y);
    doc.text(String(item.quantity), 330, y, { align: 'right' });
    doc.text(`Rs. ${item.discount_price.toFixed(2)}`, 395, y, { align: 'right' });
    doc.text(`${item.gst_percent}%`, 445, y, { align: 'right' });
    doc.text(`Rs. ${item.line_total.toFixed(2)}`, pageWidth - 48, y, { align: 'right' });

    const rowHeight = Math.max(titleLines.length * 12, 18);
    y += rowHeight + 4;
    doc.setDrawColor(241, 245, 249);
    doc.line(40, y - 4, pageWidth - 40, y - 4);
  });

  y += 14;
  const summaryX = pageWidth - 210;
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);

  doc.text('Items Subtotal:', summaryX, y);
  doc.text(`Rs. ${order.subtotal.toFixed(2)}`, pageWidth - 48, y, { align: 'right' });
  y += 16;

  if (order.discount_amount > 0) {
    doc.setTextColor(22, 163, 74);
    doc.text(`Discount${order.coupon_code ? ` (${order.coupon_code})` : ''}:`, summaryX, y);
    doc.text(`- Rs. ${order.discount_amount.toFixed(2)}`, pageWidth - 48, y, { align: 'right' });
    y += 16;
    doc.setTextColor(71, 85, 105);
  }

  doc.text('Included GST:', summaryX, y);
  doc.text(`Rs. ${order.gst_amount.toFixed(2)}`, pageWidth - 48, y, { align: 'right' });
  y += 16;

  doc.text('Delivery Charge:', summaryX, y);
  doc.text(order.delivery_charge === 0 ? 'FREE' : `Rs. ${order.delivery_charge.toFixed(2)}`, pageWidth - 48, y, {
    align: 'right',
  });
  y += 12;

  doc.setDrawColor(203, 213, 225);
  doc.line(summaryX, y, pageWidth - 40, y);
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Grand Total:', summaryX, y);
  doc.setTextColor(29, 78, 216);
  doc.text(`Rs. ${order.total_amount.toFixed(2)}`, pageWidth - 48, y, { align: 'right' });

  y += 40;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Thank you for shopping with Pawan Karyana Store, Kaithal! For support or inquiries call 9817041116.',
    pageWidth / 2,
    y,
    { align: 'center' }
  );

  return doc;
}

export function downloadOrderInvoicePdf(order: Order, store?: Partial<StoreSettings>): void {
  const doc = buildInvoiceDoc(order, store);
  doc.save(`${order.invoice_number || order.order_number}.pdf`);
}

export function printOrderInvoicePdf(order: Order, store?: Partial<StoreSettings>): void {
  const doc = buildInvoiceDoc(order, store);
  doc.autoPrint();
  const blobUrl = doc.output('bloburl');
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = String(blobUrl);
  document.body.appendChild(iframe);
  iframe.onload = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  };
}
