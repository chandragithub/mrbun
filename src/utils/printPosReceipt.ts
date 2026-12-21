export interface PosReceiptData {
  orderId: string;
  orderType: 'Food Order' | 'Bulk Party Order';
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  total: number;
  paymentMethod?: string;
  paymentStatus?: string;
  createdAt?: string;
}

export function printPosReceipt(data: PosReceiptData) {
  const win = window.open('', '_blank', 'width=360,height=640');
  if (!win) {
    alert('Please allow popups to print the POS receipt.');
    return;
  }

  const rowsHtml = data.items
    .map(
      (it) => `
      <tr>
        <td style="padding:3px 0;">${it.name} x${it.quantity}</td>
        <td style="text-align:right;padding:3px 0;">₹${Number(it.price || 0).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Receipt #${data.orderId}</title>
  <style>
    @page { margin: 4mm; size: 80mm auto; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 12px;
      color: #000;
      width: 72mm;
      margin: 0 auto;
      padding: 6px;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .line { border-top: 1px dashed #000; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
  </style>
</head>
<body>
  <div class="center bold" style="font-size:15px;">MR BUN &amp; BREW</div>
  <div class="center" style="font-size:10px;">FSSAI: 22926112000173 | Ph: 9476088111</div>
  <div class="line"></div>
  <div><span class="bold">Type:</span> ${data.orderType}</div>
  <div><span class="bold">Order #:</span> ${data.orderId}</div>
  <div><span class="bold">Date:</span> ${data.createdAt ? new Date(data.createdAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')}</div>
  <div><span class="bold">Customer:</span> ${data.customerName}</div>
  <div><span class="bold">Phone:</span> ${data.customerPhone}</div>
  ${data.deliveryAddress ? `<div><span class="bold">Address:</span> ${data.deliveryAddress}</div>` : ''}
  <div class="line"></div>
  <table>
    <thead>
      <tr>
        <th style="text-align:left;">Item</th>
        <th style="text-align:right;">Amt</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="2">Order Package / Custom Items</td></tr>'}
    </tbody>
  </table>
  <div class="line"></div>
  <table>
    <tr>
      <td class="bold" style="font-size:14px;">TOTAL</td>
      <td class="bold" style="text-align:right;font-size:14px;">₹${Number(data.total || 0).toFixed(2)}</td>
    </tr>
  </table>
  <div style="margin-top:4px;font-size:11px;">
    Payment: ${(data.paymentMethod || 'N/A').toUpperCase()} (${(data.paymentStatus || 'pending').toUpperCase()})
  </div>
  <div class="line"></div>
  <div class="center" style="font-size:11px;">Thank you for ordering from Mr Bun &amp; Brew!</div>
  <script>
    window.onload = function() {
      window.print();
    };
  </script>
</body>
</html>`);
  win.document.close();
}
