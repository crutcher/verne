// Floats.of_number takes a magnitude and a separate sign. Only zero
// and normal numbers can result from integers before overflow. Align
// the leading bit, round the discarded suffix to nearest (ties even)
// and allow a carry into the next exponent. Use integer arithmetic.
export function integerBits(format: number, sign: bigint, n: bigint) {
  const fraction = [10n, 23n, 52n][format];
  const bias = [15n, 127n, 1023n][format];
  const lead = sign << [15n, 31n, 63n][format];
  if (n === 0n) return lead;
  const exponent = BigInt(n.toString(2).length - 1);
  const infinity = (2n * bias + 1n) << fraction;
  if (exponent > bias) return lead + infinity;
  const shift = exponent - fraction;
  let mantissa = n >> shift;
  if (shift > 0n) {
    const rest = n - (mantissa << shift);
    const middle = 1n << (shift - 1n);
    if (rest > middle || rest === middle && (mantissa & 1n)) mantissa++;
  }
  return lead + ((exponent + bias - 1n) << fraction) + mantissa;
}
