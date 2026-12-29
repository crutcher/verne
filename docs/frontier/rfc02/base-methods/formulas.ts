// A finite vocabulary over free variables. Match by normal form within
// an argument type, never by a Julia name, address or operation number.
// The final theorem checks the simpler expression under the input bounds.
export const types = {
  Int64: { ctor: "int", bound: "18446744073709551616" },
  UInt8: { ctor: "fixed u8k", bound: "256" },
  Char: { ctor: "chr", bound: "4294967296" },
  Bool: { ctor: "bool", bound: "" },
};
export type Arg = keyof typeof types;
export type Formula = {
  signature: string;
  ctor: string;
  raw: string;
  simple: string;
  meaning: string;
};
export function vocabulary(): Formula[] {
  const items: Formula[] = [];
  function offer(signature: string, ctor: string, raw: string, meaning: string, simple = raw) {
    items.push({ signature, ctor, raw, simple, meaning });
  }
  const kinds = Object.keys(types) as Arg[];
  // Predict a pair of the residue and the overflow test. For signed
  // sums and differences, translate each mathematical operand by H.
  // For products compare magnitudes with the bound for that sign.
  const W = "18446744073709551616", H = "9223372036854775808";
  const mag = (v: string) => `cond (leb ${H} ${v}) (${W} - ${v}) ${v}`;
  const product = `((${mag("x")}) * (${mag("y")}))`;
  const signedOverflow = [
    `ltb (rank x + rank y) ${H} || leb (${W} + ${H}) (rank x + rank y)`,
    `ltb (rank x + ${H}) (rank y) || leb (rank y + ${H}) (rank x)`,
    `cond (eqb (cond (leb ${H} x) 1 0) (cond (leb ${H} y) 1 0)) ` +
      `(leb ${H} ${product}) (ltb ${H} ${product})`,
  ];
  const byteOverflow = ["leb 256 (x + y)", "ltb x y", "leb 256 (x * y)"];
  for (const t of ["Int64", "UInt8"] as const) {
    const wide = t === "Int64", bits = wide ? 64 : 8, modulus = wide ? W : "256";
    const pair = (n: string, flag: string) => `of_list [ ${types[t].ctor} (${n}), bool (${flag}) ]`;
    for (const [k, op] of ["+", "−", "×"].entries()) {
      const exact = `x ${op} y`;
      const n = ["x + y", `x + (${modulus} - y)`, "x * y"][k];
      const meaning = wide ? `(signed(${exact}), ${exact} outside Int64)`
        : `((${exact}) mod 256, ${exact} outside 0…255)`;
      offer(t + " " + t, "tuple",
        pair(`it.arith_int ${k} ${bits} x y % ${modulus}`, `it.overflows ${2 * k + (wide ? 0 : 1)} ${bits} x y`),
        meaning, pair(`(${n}) % ${modulus}`, (wide ? signedOverflow : byteOverflow)[k]!));
    }
  }
  offer("Bool Bool", "tuple", "of_list [ int (i.sub (cond a 1 0) (cond b 1 0)), bool false ]",
    "(x − y as Int64, false)",
    `of_list [ int (((cond a 1 0) + (${W} - (cond b 1 0))) % ${W}), bool false ]`);
  const integer = (t: Arg, j: number) => t === "Bool" ? "(cond " + "ab"[j] + " 1 0)" : "xy"[j];
  const width = { Int64: "64 true", UInt8: "8 false", Bool: "1 false", Char: "" };
  for (const left of kinds) for (const right of kinds) {
    const pair = left + " " + right;
    const chars = left === "Char" || right === "Char";
    if (chars && left !== right) {
      offer(pair, "bool", "true", "always true");
      offer(pair, "bool", "false", "always false");
      continue;
    }
    const t = [left, right];
    const n = t.map(integer);
    const atWidth = t.map((type, j) => width[type] + " " + n[j]);
    const typed = t.includes("UInt8");
    const order = n.map(v => t.includes("Int64") ? "(rank " + v + ")" : v);
    const eq = typed ? "it.eq " + atWidth.join(" ") : "eqb " + n.join(" ");
    const same = "eqb " + order.join(" ");
    offer(pair, "bool", eq, "x = y", same);
    offer(pair, "bool", "not (" + eq + ")", "x ≠ y", "not (" + same + ")");
    const less = (j: number, k: number) => typed
      ? "it.lt " + atWidth[j] + " " + atWidth[k]
      : (chars ? "ltb " : "i.less ") + n[j] + " " + n[k];
    for (const j of [0, 1]) {
      const k = 1 - j, args = order[j] + " " + order[k];
      offer(pair, "bool", less(j, k), j ? "x > y" : "x < y", "ltb " + args);
      offer(pair, "bool", "not (" + less(k, j) + ")", j ? "x ≥ y" : "x ≤ y", "leb " + args);
    }
  }
  for (const t of kinds) offer(t, types[t].ctor, t === "Bool" ? "a" : "x", "x");
  for (const [op, symbol] of [["+", "+"], ["*", "×"]]) {
    offer("Int64 Int64", "int", `(x ${op} y) % 18446744073709551616`, `signed(x ${symbol} y)`);
    const word = (x: string) => `((${x} % 256) % 256)`;
    offer("UInt8 UInt8", "fixed u8k", `((${word("x")} ${op} ${word("y")}) % 256) % 256`,
      `(x ${symbol} y) mod 256`, `(x ${op} y) % 256`);
  }
  offer("Int64", "int", "(18446744073709551616 - x) % 18446744073709551616",
    "signed(−x), including −2⁶³ → −2⁶³");
  offer("UInt8", "fixed u8k", "(255 - x) % 256", "255 − x", "255 - x");
  offer("Char", "bool", "ltb x 2147483648 && eqb (x % 16777216) 0", "x < 2³¹ and x mod 2²⁴ = 0");
  offer("Char", "bool", "leb 805306368 x && leb x 956301312", "48·2²⁴ ≤ x ≤ 57·2²⁴");
  offer("Bool", "bool", "not a", "not x");
  offer("Bool Bool", "bool", "a && b", "x and y");
  offer("Bool Bool", "bool", "a || b", "x or y");
  offer("Bool Bool", "bool", "cond a (not b) b", "x ≠ y");
  offer("Bool Bool", "bool", "cond a b (not b)", "x = y");
  return items;
}

// Keep these forms separate to measure what the old vocabulary missed.
// They apply to any function of the given signature.
export function unaryExtension(): Formula[] {
  const items: Formula[] = [];
  for (const signature of Object.keys(types)) {
    for (const raw of ["false", "true"]) {
      items.push({ signature, ctor: "bool", raw, simple: raw, meaning: "always " + raw });
    }
  }
  items.push({ signature: "Bool", ctor: "int", raw: "cond a 1 0", simple: "cond a 1 0",
    meaning: "0 for false and 1 for true" });
  return items;
}
