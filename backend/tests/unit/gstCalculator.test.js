const {
  calculateLineItemGst,
  calculateOrderTotals,
  getIndianFinancialYear,
  formatInvoiceNumber,
} = require('../../src/utils/gstCalculator');

describe('GST Calculator Utility', () => {
  test('calculates intra-state CGST and SGST accurately (5% slab)', () => {
    const line = calculateLineItemGst({
      unitPrice: '145.00',
      quantity: 100,
      gstRate: '5.00',
      isIntraState: true,
    });

    expect(line.taxableAmount).toBe('14500.00');
    expect(line.cgstRate).toBe('2.50');
    expect(line.sgstRate).toBe('2.50');
    expect(line.igstRate).toBe('0.00');
    expect(line.cgstAmount).toBe('362.50');
    expect(line.sgstAmount).toBe('362.50');
    expect(line.igstAmount).toBe('0.00');
    expect(line.totalTax).toBe('725.00');
    expect(line.totalAmount).toBe('15225.00');
  });

  test('calculates inter-state IGST accurately (12% slab)', () => {
    const line = calculateLineItemGst({
      unitPrice: '265.00',
      quantity: 20,
      gstRate: '12.00',
      isIntraState: false,
    });

    expect(line.taxableAmount).toBe('5300.00');
    expect(line.cgstAmount).toBe('0.00');
    expect(line.sgstAmount).toBe('0.00');
    expect(line.igstRate).toBe('12.00');
    expect(line.igstAmount).toBe('636.00');
    expect(line.totalTax).toBe('636.00');
    expect(line.totalAmount).toBe('5936.00');
  });

  test('calculates mixed GST rates (5%, 12%, 18%) for an intra-state order with decimal rounding', () => {
    const totals = calculateOrderTotals({
      sellerStateCode: '24',
      placeOfSupplyCode: '24',
      items: [
        { sku: 'A', unitPrice: '145.00', quantity: 10, gstRate: '5.00' }, // 1450 + 72.50 (36.25+36.25)
        { sku: 'B', unitPrice: '265.00', quantity: 5, gstRate: '12.00' }, // 1325 + 159.00 (79.50+79.50)
        { sku: 'C', unitPrice: '490.00', quantity: 2, gstRate: '18.00' }, // 980 + 176.40 (88.20+88.20)
      ],
    });

    expect(totals.isIntraState).toBe(true);
    expect(totals.subtotal).toBe('3755.00');
    expect(totals.totalCgst).toBe('203.95');
    expect(totals.totalSgst).toBe('203.95');
    expect(totals.totalIgst).toBe('0.00');
    expect(totals.totalTax).toBe('407.90');
    expect(totals.rawGrandTotal).toBe('4162.90');
    expect(totals.roundOff).toBe('0.10');
    expect(totals.totalAmount).toBe('4163.00');
  });

  test('calculates inter-state order totals when placeOfSupply differs from seller state', () => {
    const totals = calculateOrderTotals({
      sellerStateCode: '24',
      placeOfSupplyCode: '27',
      items: [
        { sku: 'S1', unitPrice: '1850.00', quantity: 5, gstRate: '5.00' }, // 9250 + 462.50 IGST
      ],
    });

    expect(totals.isIntraState).toBe(false);
    expect(totals.subtotal).toBe('9250.00');
    expect(totals.totalCgst).toBe('0.00');
    expect(totals.totalSgst).toBe('0.00');
    expect(totals.totalIgst).toBe('462.50');
    expect(totals.rawGrandTotal).toBe('9712.50');
    expect(totals.totalAmount).toBe('9713.00');
  });

  test('computes Indian Financial Year in IST and formats <= 16-char invoice numbers', () => {
    expect(getIndianFinancialYear(new Date('2026-04-01T00:00:00+05:30'))).toBe('2026-27');
    expect(getIndianFinancialYear(new Date('2026-12-20T12:00:00+05:30'))).toBe('2026-27');
    expect(getIndianFinancialYear(new Date('2027-03-31T18:29:59Z'))).toBe('2026-27'); // 23:59:59 IST Mar 31
    expect(getIndianFinancialYear(new Date('2027-03-31T19:30:00Z'))).toBe('2027-28'); // 01:00:00 IST Apr 1

    const num = formatInvoiceNumber('TW', '2026-27', 1);
    expect(num).toBe('TW/26-27/0001');
    expect(num.length).toBeLessThanOrEqual(16);
  });
});
