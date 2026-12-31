// What the user types in a decimal field (amount, quantity, fees).

/**
 * French decimal comma while typing: "140.00" becomes "140,00", for those
 * used to the dot. The comma stays the only separator shown; validation
 * happens elsewhere.
 */
export function normalizeDecimalInput(text: string): string {
  return text.replaceAll('.', ',');
}
