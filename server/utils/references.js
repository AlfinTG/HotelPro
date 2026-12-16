const crypto = require('crypto');

// Unambiguous characters: no 0/O, 1/I/L.
const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += REF_ALPHABET[crypto.randomInt(0, REF_ALPHABET.length)];
  }
  return out;
}

/** Public booking reference, e.g. HP-7K2M9Q. */
function generateBookingReference() {
  return `HP-${randomCode(6)}`;
}

/** Demo payment reference. No real payment provider is involved. */
function generatePaymentReference() {
  return `SIM-${Date.now().toString(36).toUpperCase()}-${randomCode(4)}`;
}

function invoiceNumberFor(reference) {
  return `INV-${reference}`;
}

module.exports = { generateBookingReference, generatePaymentReference, invoiceNumberFor };
