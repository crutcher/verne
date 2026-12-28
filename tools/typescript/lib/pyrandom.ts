/**
 * Python's `random.Random`, exactly (#829, #1818): the Mersenne Twister (MT19937), seeded from an
 * integer as CPython seeds it (`init_by_array` over the integer's 32-bit words, least significant first),
 * with `getrandbits`, `randint`, `randrange` and `random` drawing as CPython's do. A port that draws
 * from a seed (jtree_check, spec_lex's fuzzing) then makes the cases the Python tool made.
 */
const N = 624;
const M = 397;

export class PyRandom {
  private mt = new Uint32Array(N);
  private index = N + 1;

  constructor(seed: number | bigint = 0) {
    this.seed(seed);
  }

  /** CPython's `random_seed` for an integer: its absolute value's 32-bit words, least significant first. */
  seed(seed: number | bigint): void {
    let n = BigInt(seed);
    if (n < 0n) n = -n;
    const key: number[] = [];
    while (n > 0n) {
      key.push(Number(n & 0xffffffffn));
      n >>= 32n;
    }
    this.initByArray(key.length ? key : [0]);
  }

  private initGenrand(s: number): void {
    const mt = this.mt;
    mt[0] = s >>> 0;
    for (let i = 1; i < N; i++) {
      const prev = mt[i - 1] ?? 0;
      const x = prev ^ (prev >>> 30);
      // 1812433253 * x + i, modulo 2^32, without losing bits to floating point.
      mt[i] = (Math.imul(1812433253, x) + i) >>> 0;
    }
    this.index = N;
  }

  private initByArray(key: number[]): void {
    const mt = this.mt;
    this.initGenrand(19650218);
    let i = 1;
    let j = 0;
    for (let k = Math.max(N, key.length); k > 0; k--) {
      const prev = mt[i - 1] ?? 0;
      const x = prev ^ (prev >>> 30);
      mt[i] = (((mt[i] ?? 0) ^ Math.imul(x, 1664525)) + (key[j] ?? 0) + j) >>> 0;
      i++;
      j++;
      if (i >= N) {
        mt[0] = mt[N - 1] ?? 0;
        i = 1;
      }
      if (j >= key.length) j = 0;
    }
    for (let k = N - 1; k > 0; k--) {
      const prev = mt[i - 1] ?? 0;
      const x = prev ^ (prev >>> 30);
      mt[i] = (((mt[i] ?? 0) ^ Math.imul(x, 1566083941)) - i) >>> 0;
      i++;
      if (i >= N) {
        mt[0] = mt[N - 1] ?? 0;
        i = 1;
      }
    }
    mt[0] = 0x80000000;
  }

  /** The next 32 bits (`genrand_uint32`). */
  uint32(): number {
    const mt = this.mt;
    if (this.index >= N) {
      for (let kk = 0; kk < N; kk++) {
        const y = ((mt[kk] ?? 0) & 0x80000000) | ((mt[(kk + 1) % N] ?? 0) & 0x7fffffff);
        mt[kk] = (mt[(kk + M) % N] ?? 0) ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      this.index = 0;
    }
    let y = mt[this.index++] ?? 0;
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  /** `getrandbits(k)`: k random bits, from 32-bit words, the first word the least significant. */
  getrandbits(k: number): bigint {
    if (k < 0) throw new RangeError("number of bits must be non-negative");
    if (k === 0) return 0n;
    if (k <= 32) return BigInt(this.uint32() >>> (32 - k));
    let out = 0n;
    let shift = 0n;
    for (let left = k; left > 0; left -= 32) {
      let r = this.uint32();
      if (left < 32) r >>>= 32 - left;
      out |= BigInt(r) << shift;
      shift += 32n;
    }
    return out;
  }

  /** A random integer in [0, n), n > 0 (`_randbelow_with_getrandbits`). */
  randbelow(n: number): number {
    const big = BigInt(n);
    const k = big.toString(2).length;
    let r = this.getrandbits(k);
    while (r >= big) r = this.getrandbits(k);
    return Number(r);
  }

  /** `randbelow` for any size of `n` > 0, as a bigint: the words `getrandbits` draws are the same. */
  randbelowBig(n: bigint): bigint {
    const k = n.toString(2).length;
    let r = this.getrandbits(k);
    while (r >= n) r = this.getrandbits(k);
    return r;
  }

  /** `randint(a, b)` for any size of integer (a choice up to 2^64 - 1, a power's exponent). */
  randintBig(a: bigint, b: bigint): bigint {
    if (b < a) throw new RangeError(`empty range in randint(${a}, ${b})`);
    return a + this.randbelowBig(b - a + 1n);
  }

  /** `randint(a, b)`: a random integer in [a, b]. */
  randint(a: number, b: number): number {
    if (b < a) throw new RangeError(`empty range in randint(${a}, ${b})`);
    return a + this.randbelow(b - a + 1);
  }

  /** `randrange(start, stop)` with a step of 1. */
  randrange(start: number, stop?: number): number {
    if (stop === undefined) {
      if (start > 0) return this.randbelow(start);
      throw new RangeError("empty range for randrange()");
    }
    if (stop - start > 0) return start + this.randbelow(stop - start);
    throw new RangeError(`empty range in randrange(${start}, ${stop})`);
  }

  /** `random()`: a float in [0, 1), from 53 random bits. */
  random(): number {
    const a = this.uint32() >>> 5;
    const b = this.uint32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  /** `choice(seq)`. */
  choice<T>(seq: readonly T[]): T {
    if (seq.length === 0) throw new RangeError("Cannot choose from an empty sequence");
    return seq[this.randbelow(seq.length)] as T;
  }

  /** `shuffle(x)`, in place: from the end down, each item swapped with one at or before it. */
  shuffle<T>(x: T[]): void {
    for (let i = x.length - 1; i >= 1; i--) {
      const j = this.randbelow(i + 1);
      [x[i], x[j]] = [x[j] as T, x[i] as T];
    }
  }

  /**
   * `sample(population, k)`: k distinct places of `population`, in the order drawn. CPython draws from
   * a shrinking pool when the population is small next to the set it would keep (`setsize`), and
   * otherwise redraws a place already taken; the draws, and so the sample, follow the same branch.
   */
  sample<T>(population: readonly T[], k: number): T[] {
    const n = population.length;
    if (!(0 <= k && k <= n)) throw new RangeError("Sample larger than population or is negative");
    const result: T[] = [];
    let setsize = 21;
    if (k > 5) setsize += 4 ** Math.ceil(Math.log(k * 3) / Math.log(4));
    if (n <= setsize) {
      const pool = [...population];
      for (let i = 0; i < k; i++) {
        const j = this.randbelow(n - i);
        result.push(pool[j] as T);
        pool[j] = pool[n - i - 1] as T;
      }
    } else {
      const selected = new Set<number>();
      for (let i = 0; i < k; i++) {
        let j = this.randbelow(n);
        while (selected.has(j)) j = this.randbelow(n);
        selected.add(j);
        result.push(population[j] as T);
      }
    }
    return result;
  }
}
