/**
 * Exact Decimal-based Indian GST Calculation Utility
 *
 * NOTE: This implementation follows standard Indian GST arithmetic rules
 * (intra-state = CGST + SGST split equally; inter-state = IGST).
 * It is NOT legally certified tax advice. Product HSN codes and GST rates
 * are stored per product so they can be verified and updated against
 * current CBIC/GST Council notifications.
 */
const Decimal = require('decimal.js');

// Use standard financial half-up rounding with high intermediate precision
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const round2 = (value) => new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

/**
 * Determine Indian Financial Year (April 1 to March 31) in IST (Asia/Kolkata).
 * Example: 2026-12-20 -> "2026-27", 2027-03-31T19:30:00Z (2027-04-01 IST) -> "2027-28"
 */
const getIndianFinancialYear = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(d);
  const year = parseInt(parts.find((p) => p.type === 'year').value, 10);
  const month = parseInt(parts.find((p) => p.type === 'month').value, 10);
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
};

/**
 * Format sequential GST invoice number (max 16 chars per Rule 46 CGST Rules).
 * Example: TW/26-27/0001 (13 chars)
 */
const formatInvoiceNumber = (prefix, financialYear, sequenceNumber) => {
  const cleanPrefix = String(prefix || 'TW').toUpperCase().slice(0, 4);
  // Shorten "2026-27" -> "26-27" to stay comfortably inside GST's 16-char invoice number limit
  const shortFy = financialYear.length === 7 ? financialYear.slice(2) : financialYear;
  const seq = String(sequenceNumber).padStart(4, '0');
  return `${cleanPrefix}/${shortFy}/${seq}`;
};

/**
 * Calculate GST breakdown for a single line item.
 */
const calculateLineItemGst = ({ unitPrice, quantity, gstRate, isIntraState }) => {
  const price = new Decimal(unitPrice);
  const qty = new Decimal(quantity);
  const rate = new Decimal(gstRate);

  if (price.isNegative() || qty.lte(0) || rate.isNegative() || rate.gt(28)) {
    throw new Error('Invalid unitPrice, quantity, or gstRate for GST calculation.');
  }

  const taxableAmount = round2(price.mul(qty));

  let cgstRate = new Decimal(0);
  let sgstRate = new Decimal(0);
  let igstRate = new Decimal(0);
  let cgstAmount = new Decimal(0);
  let sgstAmount = new Decimal(0);
  let igstAmount = new Decimal(0);

  if (isIntraState) {
    cgstRate = rate.div(2).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    sgstRate = rate.minus(cgstRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    cgstAmount = round2(taxableAmount.mul(cgstRate).div(100));
    sgstAmount = round2(taxableAmount.mul(sgstRate).div(100));
  } else {
    igstRate = rate.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    igstAmount = round2(taxableAmount.mul(igstRate).div(100));
  }

  const totalTax = round2(cgstAmount.plus(sgstAmount).plus(igstAmount));
  const totalAmount = round2(taxableAmount.plus(totalTax));

  return {
    unitPrice: round2(price).toFixed(2),
    quantity: qty.toNumber(),
    taxableAmount: taxableAmount.toFixed(2),
    gstRate: rate.toDecimalPlaces(2).toFixed(2),
    cgstRate: cgstRate.toFixed(2),
    sgstRate: sgstRate.toFixed(2),
    igstRate: igstRate.toFixed(2),
    cgstAmount: cgstAmount.toFixed(2),
    sgstAmount: sgstAmount.toFixed(2),
    igstAmount: igstAmount.toFixed(2),
    totalTax: totalTax.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
  };
};

/**
 * Calculate GST breakdown for an entire order/invoice.
 * Applies standard nearest-rupee round-off on the grand total.
 */
const calculateOrderTotals = ({ items, sellerStateCode, placeOfSupplyCode }) => {
  const isIntraState =
    String(sellerStateCode).trim().padStart(2, '0') ===
    String(placeOfSupplyCode).trim().padStart(2, '0');

  let subtotal = new Decimal(0);
  let totalCgst = new Decimal(0);
  let totalSgst = new Decimal(0);
  let totalIgst = new Decimal(0);

  const calculatedItems = items.map((item) => {
    const line = calculateLineItemGst({
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      gstRate: item.gstRate,
      isIntraState,
    });

    subtotal = subtotal.plus(line.taxableAmount);
    totalCgst = totalCgst.plus(line.cgstAmount);
    totalSgst = totalSgst.plus(line.sgstAmount);
    totalIgst = totalIgst.plus(line.igstAmount);

    return {
      ...item,
      ...line,
    };
  });

  subtotal = round2(subtotal);
  totalCgst = round2(totalCgst);
  totalSgst = round2(totalSgst);
  totalIgst = round2(totalIgst);
  const totalTax = round2(totalCgst.plus(totalSgst).plus(totalIgst));
  const rawGrandTotal = round2(subtotal.plus(totalTax));
  const roundedGrandTotal = rawGrandTotal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const roundOff = round2(roundedGrandTotal.minus(rawGrandTotal));

  return {
    isIntraState,
    items: calculatedItems,
    subtotal: subtotal.toFixed(2),
    totalCgst: totalCgst.toFixed(2),
    totalSgst: totalSgst.toFixed(2),
    totalIgst: totalIgst.toFixed(2),
    totalTax: totalTax.toFixed(2),
    rawGrandTotal: rawGrandTotal.toFixed(2),
    roundOff: roundOff.toFixed(2),
    totalAmount: roundedGrandTotal.toFixed(2),
  };
};

module.exports = {
  Decimal,
  round2,
  getIndianFinancialYear,
  formatInvoiceNumber,
  calculateLineItemGst,
  calculateOrderTotals,
};
