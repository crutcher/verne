import { expect, test } from "bun:test";
import { partsOf, SOURCE_DIR } from "./prelude.ts";

test("the Float64 specializations use the pinned literals and keep their helpers local", () => {
  const part = partsOf().parts.find(p => p.path === `${SOURCE_DIR}/trig.jl`)!;
  const text = new TextDecoder().decode(part.bytes);
  expect(part.rc1).toBe("special/trig.jl");
  expect(text.match(/^function .*$/gm)).toEqual(["function sin(x::Float64)", "function cos(x::Float64)"]);
  expect(text).not.toMatch(/@horner|\bD[SC]\d|^const /m);
  expect(text.match(/Core\.Intrinsics\.fma_float\(/g)).toHaveLength(14);
  expect(text.match(/Base\.Math\.rem_pio2_kernel\(x\)/g)).toHaveLength(2);
  expect(text).toContain("b + (((1.0-b)-half) + (z*r-y*lo))");
  expect(text).toContain("y-((z*(0.5*lo-v*r)-lo)-v*");
  expect(text).toContain("Copyright (C) 1993 by Sun Microsystems, Inc.");
});
