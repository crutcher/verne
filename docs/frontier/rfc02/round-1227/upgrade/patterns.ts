// Draw the tables and the patterns once. Each row compares the prefix before
// the bar with the whole row. Method positions count from zero.
const seed = 3243169705
let state = seed % 2147483647
function draw(n: number): number {
  do {
    state = 48271 * state % 2147483647
  } while (state - 1 >= 2147483646 - 2147483646 % n)
  return (state - 1) % n
}
function shuffle<T>(values: T[]): T[] {
  const a = [...values]
  for (let i = a.length - 1; i > 0; --i) {
    const j = draw(i + 1)
    const temp = a[j]
    a[j] = a[i]
    a[i] = temp
  }
  return a
}

// A = Any, Z = Integer, S = Signed, U = Unsigned, I = Int64, B = Bool,
// W = UInt64. L = Union{Int64,Bool}, R = Union{Signed,UInt64}.
// =X stands for (::T, ::T) where T<:X. No repetitions or replacements.
const atoms = [..."AZSUIBW"]
const unions = ["L", "R"]
const slots = [...atoms, ...unions]
const product = slots.flatMap(x => slots.map(y => x + y))
const crossed = product.filter(p => !p.includes("A"))
const plain = product.filter(p => !/[LR]/.test(p))
const seen = new Set<string>()
console.log("lot\tbefore\tadded\tpatterns")
while (seen.size < 40) {
  const i = seen.size
  const size = 3 + draw(3)
  let pool: string[]
  if (i < 10) {
    // One axis can vary freely. Vary which side it is.
    const pair = (x: string) => i % 2 ? "A" + x : x + "A"
    pool = [pair(unions[draw(2)]), ...shuffle(atoms).slice(0, size - 1).map(pair)]
  } else {
    // Crossed methods with a union. Half the whole draw also has a diagonal.
    const diag = i < 20 ? [] : ["=" + [..."AZSU"][draw(4)]]
    const u = shuffle(crossed.filter(p => /[LR]/.test(p)))[0]
    pool = [u, ...diag, ...shuffle(plain).slice(0, size - 1 - diag.length)]
  }
  const methods = shuffle(pool)
  if (seen.has(methods.join(" "))) continue
  seen.add(methods.join(" "))
  const w = size - 1 - draw(2)
  const patterns = ["ZZ", "ZI", "IZ", ...shuffle(["ZB", "BZ", "WZ", "ZW"]).slice(0, 2)]
  console.log([i, methods.slice(0, w).join(" "), methods.slice(w).join(" "), patterns.join(" ")].join("\t"))
}
