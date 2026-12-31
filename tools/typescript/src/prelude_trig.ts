/**
 * Float64 specialization of the two pinned methods in trig.jl (#4031, #1541).
 * Julia v1.14.0-rc2, ca0c5c992f, julia>=1.14. The pins keep the actual
 * methods and constants. Keep their first lines and their license in the bytes.
 * Inline the scalar kernels and the first two-constant reduction. No new names
 * in Base. Replace this step when Base.Math can run the source unchanged.
 *
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";

export const TRIG_KERNELS = `${cratePath("lower")}/prelude/trig_kernels.jl`;

// base/special/trig.jl:68-81,134-149. Inline the four straight-line bodies.
// y and lo hold the two fields of a DoubleFloat64. Give the powers of y
// plain names, distinct from the cosine kernel's local w.
function kernel(source: string, sine: boolean, pair: boolean): string {
  const name = sine ? "sin_kernel" : "cos_kernel";
  const signature = `@inline function ${name}(y::${pair ? "DoubleFloat64" : "Float64"})\n`;
  const body = source.split(signature)[1]?.split("\nend")[0];
  if (!body) throw new Error(`missing ${signature}`);

  // math.jl:75-86,157-160. Each @horner has two or three coefficients.
  // Bind the two innermost steps first, as numbered by the fusion map.
  const steps: string[] = [];
  const fma = (a: string, b: string) => `Core.Intrinsics.fma_float(z, ${a}, ${b})`;
  const lines = body.trim().replace(/\bw\b/g, "b").replaceAll("half_y²", "half")
    .replaceAll("y.hi", "y").replaceAll("y.lo", "lo")
    .replaceAll("y²", "z").replaceAll("y³", "v").replaceAll("y⁴", "w")
    .replace(/([zw]\*w)\*@horner/g, "($1)*@horner")
    .replace(/@horner\(z, (D[SC]\d), (D[SC]\d)(?:, (D[SC]\d))?\)/g, (_, a: string, b: string, c?: string) => {
      const temp = steps.length === 0 ? "p" : "q";
      steps.push(`${temp} = ${c ? fma(c, b) : fma(b, a)}`);
      return c ? fma(temp, a) : temp;
    }).split("\n").map(line => line.trim().replace(/\s*=\s*/, " = "));
  const r = lines.findIndex(line => line.startsWith("r = "));
  if (r < 0 || steps.length !== 2) throw new Error(`unexpected polynomial in ${signature}`);
  lines.splice(r, 0, ...steps);
  lines.push(`value = ${lines.pop()}`);
  return lines.map(line => `        ${line}`).join("\n");
}

// rem_pio2.jl:48-56,222-238. For |n|=1 every product by n is exact.
// The open upper bound and closed lower bound avoid both 0x921fb buckets.
// Beyond this strip, leave the unavailable Math method as a coded refusal.
function method(kernels: string, sine: boolean): string {
  const t = kernels.match(/pio2_1 = (\S+)/)?.[1];
  const u = kernels.match(/pio2_1t = (\S+)/)?.[1];
  if (!t || !u) throw new Error("missing two-constant reduction");
  const name = sine ? "sin" : "cos";
  const tiny = sine ? "1.4901161193847656e-8" : "1.0536712127723509e-8";
  return `function ${name}(x::Float64)
    a = Core.Intrinsics.abs_float(x)
    if a < 0.7853981633974483
        if a < ${tiny}
            return ${sine ? "x" : "1.0"}
        end
        y = x
${kernel(kernels, sine, false)}
        return value
    end
    if x != x
        return x
    end
    h = Core.Intrinsics.bitcast(Int64, a) >>> 32
    if 1072243196 <= h && h < 1073291771
        t = ${t}
        u = ${u}
        if x < 0.0
            t = -t
            u = -u
        end
        s = x-t
        y = s-u
        lo = (s-y)-u
${kernel(kernels, !sine, true)}
        if x < 0.0
            return ${sine ? "-value" : "value"}
        end
        return ${sine ? "value" : "-value"}
    end
    Base.Math.rem_pio2_kernel(x)
end`;
}

export function specializeTrig(source: string, root = ROOT): string {
  const kernels = readFileSync(join(root, TRIG_KERNELS), "utf8");
  const coefficients = new Map(Array.from(source.matchAll(/^const (D[SC][1-6]) = (.+)$/gm), m => [m[1]!, m[2]!]));
  if (coefficients.size !== 12) throw new Error("expected the twelve pinned trig coefficients");
  const body = (sine: boolean) => method(kernels, sine).replace(/D[SC][1-6]/g, key => `(${coefficients.get(key)!})`);
  return source.replace(/^function sin\([\s\S]*?^const DS6 = .+$/m, () => body(true))
    .replace(/^function cos\([\s\S]*?^const DC6 = .+$/m, () => body(false));
}

if (import.meta.main) process.stdout.write(specializeTrig(await Bun.stdin.text()));
