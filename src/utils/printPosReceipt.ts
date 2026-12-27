import { Order, PartyOrderBooking } from '../types';

export interface PosReceiptItem {
  name: string;
  quantity: number;
  price: number;
  variant?: string;
}

export interface PosReceiptData {
  orderId: string;
  orderType: 'Food Order' | 'Bulk Party Order';
  customerName: string;
  customerPhone: string;
  deliveryType?: string;
  deliveryAddress?: string;
  orderNotes?: string;
  fssaiLicense?: string;
  items: PosReceiptItem[];
  subtotal?: number;
  discount?: number;
  tax?: number;
  deliveryFee?: number;
  total: number;
  paymentMethod?: string;
  paymentStatus?: string;
  createdAt?: string;
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatCurrency = (amount: unknown): string => `₹${Number(amount || 0).toFixed(2)}`;

/**
 * Print an order or booking receipt formatted exclusively for 58mm thermal POS machines.
 */
export function printPosReceipt(data: PosReceiptData) {
  const win = window.open('', '_blank', 'width=320,height=640');
  if (!win) {
    alert('Please allow popups to print the 58mm POS receipt.');
    return;
  }

  const rowsHtml = data.items
    .map(
      (it) => `
      <tr>
        <td style="padding:2px 4px 2px 0;vertical-align:top;word-break:break-word;">
          ${escapeHtml(it.quantity)}x ${escapeHtml(it.name)}${
        it.variant ? `<div style="font-size:9px;color:#222;">${escapeHtml(it.variant)}</div>` : ''
      }
        </td>
        <td style="text-align:right;padding:2px 0;vertical-align:top;white-space:nowrap;">${formatCurrency(it.price)}</td>
      </tr>`
    )
    .join('');

  const hasCostBreakdown =
    data.subtotal !== undefined ||
    (data.discount ?? 0) > 0 ||
    data.tax !== undefined ||
    data.deliveryFee !== undefined;

  const breakdownHtml = hasCostBreakdown
    ? `
    <table style="font-size:10px;">
      ${
        data.subtotal !== undefined
          ? `<tr><td>Subtotal</td><td style="text-align:right;">${formatCurrency(data.subtotal)}</td></tr>`
          : ''
      }
      ${
        (data.discount ?? 0) > 0
          ? `<tr><td>Discount</td><td style="text-align:right;">-${formatCurrency(data.discount)}</td></tr>`
          : ''
      }
      ${
        data.tax !== undefined
          ? `<tr><td>GST (5%)</td><td style="text-align:right;">${formatCurrency(data.tax)}</td></tr>`
          : ''
      }
      ${
        data.deliveryFee !== undefined
          ? `<tr><td>Delivery</td><td style="text-align:right;">${formatCurrency(data.deliveryFee)}</td></tr>`
          : ''
      }
    </table>
    <div class="line"></div>`
    : '';

  const formattedDate = data.createdAt
    ? new Date(data.createdAt).toLocaleString('en-IN')
    : new Date().toLocaleString('en-IN');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>POS Receipt #${escapeHtml(data.orderId)}</title>
  <style>
    @page {
      size: 58mm auto;
      margin: 2mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.3;
    }
    .receipt {
      width: 52mm;
      max-width: 52mm;
      margin: 0 auto;
      padding: 2mm 1mm;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 5px 0; }
    .meta div { margin: 1px 0; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { border-bottom: 1px dashed #000; padding-bottom: 2px; font-size: 10px; }
    @media print {
      html, body { width: 58mm; }
      .receipt { width: 52mm; margin: 0 auto; }
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center bold" style="font-size:14px;letter-spacing:0.3px;">MR BUN &amp; BREW</div>
    <div class="center" style="font-size:9px;">Tax Invoice • POS 58mm Receipt</div>
    <div class="center" style="font-size:9px;">FSSAI: ${escapeHtml(data.fssaiLicense || '22926112000173')}</div>
    <div class="center" style="font-size:9px;">Ph: 9476088111 | contact@mrbun.in</div>
    <div class="line"></div>
    <div class="meta" style="font-size:10px;">
      <div><span class="bold">Order #:</span> ${escapeHtml(data.orderId)}</div>
      <div><span class="bold">Type:</span> ${escapeHtml(data.orderType)}${
    data.deliveryType ? ` (${escapeHtml(data.deliveryType.toUpperCase())})` : ''
  }</div>
      <div><span class="bold">Date:</span> ${escapeHtml(formattedDate)}</div>
      <div><span class="bold">Customer:</span> ${escapeHtml(data.customerName)}</div>
      <div><span class="bold">Phone:</span> ${escapeHtml(data.customerPhone)}</div>
      ${
        data.deliveryAddress
          ? `<div><span class="bold">Addr:</span> ${escapeHtml(data.deliveryAddress)}</div>`
          : ''
      }
      ${
        data.orderNotes
          ? `<div><span class="bold">Note:</span> ${escapeHtml(data.orderNotes)}</div>`
          : ''
      }
    </div>
    <div class="line"></div>
    <table>
      <thead>
        <tr>
          <th style="text-align:left;">Item</th>
          <th style="text-align:right;">Amt</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="2">Custom Order Items</td></tr>'}
      </tbody>
    </table>
    <div class="line"></div>
    ${breakdownHtml}
    <table>
      <tr>
        <td class="bold" style="font-size:13px;">TOTAL</td>
        <td class="bold" style="text-align:right;font-size:13px;">${formatCurrency(data.total)}</td>
      </tr>
    </table>
    <div style="margin-top:4px;font-size:10px;">
      <span class="bold">Payment:</span> ${escapeHtml((data.paymentMethod || 'N/A').toUpperCase())} (${escapeHtml((data.paymentStatus || 'pending').toUpperCase())})
    </div>
    <div class="line"></div>
    <div class="center" style="font-size:10px;">Thank you for ordering!</div>
    <div class="center" style="font-size:9px;">Mr Bun &amp; Brew</div>
  </div>
  <script>
    window.onload = function() {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`);
  win.document.close();
}

export function printOrderPosReceipt(order: Order) {
  printPosReceipt({
    orderId: order.id,
    orderType: 'Food Order',
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    deliveryType: order.deliveryType,
    deliveryAddress: order.deliveryAddress,
    orderNotes: order.orderNotes,
    fssaiLicense: order.fssaiLicense,
    items: (order.items || []).map((item) => {
      const variants: string[] = [];
      if (item.selectedSize) variants.push(item.selectedSize);
      if (item.selectedBun) variants.push(item.selectedBun);
      if (item.cheeseBurst) variants.push('+Cheese Burst');
      if (item.extraTopping) variants.push('+Extra Topping');
      if (item.notes) variants.push(item.notes);
      return {
        name: item.product?.name || 'Item',
        quantity: item.quantity || 1,
        price: item.totalPrice || 0,
        variant: variants.length > 0 ? variants.join(' • ') : undefined,
      };
    }),
    subtotal: order.subtotal,
    discount: order.discount,
    tax: order.tax,
    deliveryFee: order.deliveryFee,
    total: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  });
}

export function printPartyOrderPosReceipt(party: PartyOrderBooking) {
  printPosReceipt({
    orderId: party.id,
    orderType: 'Bulk Party Order',
    customerName: party.fullName,
    customerPhone: party.phone,
    deliveryAddress: party.venueAddress,
    orderNotes: party.customNotes,
    items: [
      {
        name: `${party.eventType} (${party.guestCount} Guests)`,
        quantity: 1,
        price: party.budgetEstimate,
        variant: `${party.packageName || 'Custom Package'} • ${party.eventDate} @ ${party.eventTime}`,
      },
    ],
    total: party.budgetEstimate,
    paymentMethod: party.paymentMethod || 'online',
    paymentStatus: party.paymentStatus || 'pending',
    createdAt: party.createdAt,
  });
}
