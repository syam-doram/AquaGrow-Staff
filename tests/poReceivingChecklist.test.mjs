import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('godown checklist repeats PO metadata, paginates products and leaves all batch and rate fields blank', async () => {
  const server = await createServer({ server: { middlewareMode: true, watch: null }, appType: 'custom' });
  try {
    const { PoReceivingChecklistPages } = await server.ssrLoadModule('/src/components/PoReceivingChecklist.tsx');
    const po = { poNumber: 'PO-TEST-1', status: 'ORDERED', orderDate: '2026-12-29', companyName: 'CPF',
      vehicleDetails: { vehicleNumber: 'AP26AB1234' },
      items: Array.from({ length: 7 }, (_, i) => ({
        productId: String(i), productName: 'Test product '+i, productCode: 'CODE-'+i,
        packageType: 'Bag', packSize: 25, measurementUnit: 'kg', orderedPackages: 5,
        receivedPackages: 1, inReviewPackages: 1, pendingPackages: 4,
        batchNumber: 'SHOULD-NOT-PRINT', manufactureDate: '2026-01-01', expiryDate: '2027-01-01',
        printedMrpPerPackage: 99999999, wholesaleRatePaise: 87654321, purchaseDiscountPercent: 98.765,
      })) };
    const html = renderToStaticMarkup(createElement(PoReceivingChecklistPages, { po, supplier: 'Test supplier' }));
    assert.equal((html.match(/class="po-receiving-print-page"/g) || []).length, 3);
    assert.equal((html.match(/PO-TEST-1/g) || []).length, 3);
    assert.equal((html.match(/Test supplier/g) || []).length, 3);
    assert.equal((html.match(/<td /g) || []).length, 7 * 2 * 9);
    assert.equal((html.match(/Due <b>3<\/b>/g) || []).length, 7);
    assert.match(html, /MFG date/);
    assert.match(html, /Expiry date/);
    assert.match(html, /MRP \/ pack/);
    assert.match(html, /Page 3 of 3/);
    assert.match(html, /Bag \(25 kg\)/);
    for (let i = 0; i < 7; i++) assert.equal((html.match(new RegExp('Test product '+i, 'g')) || []).length, 1);
    for (const privateValue of ['SHOULD-NOT-PRINT', '99999999', '87654321', '98.765', '2026-01-01', '2027-01-01']) assert.ok(!html.includes(privateValue));
  } finally {
    await server.close();
  }
});
