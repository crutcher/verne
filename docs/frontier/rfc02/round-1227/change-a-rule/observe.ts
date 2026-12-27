// Compare Julia's existing opt-in mechanism with its checked primitive.
// Each macro expansion affects only its fresh, disposable Julia process.
import { homedir } from "node:os";
import { strict as assert } from "node:assert";
const probe = `
function test(label, f, a, b)
    try
        println(label, " ", f(a,b))
    catch e
        println(label, " ", nameof(typeof(e)))
    end
end
for T in (Int64, Int128, UInt128)
    m = which(*, (T,T))
    println(T, " * ", m.file, " ", m.line)
    test("ordinary", *, typemax(T), T(2))
    test("explicit", *%, typemax(T), T(2))
    test("checked", Base.Checked.checked_mul, typemax(T), T(2))
end
test("mixed-one", +, Int8(-1), UInt8(1))
test("mixed-zero", +, Int8(-1), UInt8(0))
for op in (sum, v -> reduce(+, v))
    try
        println("reduction ", op(Int8[100, 28]))
    catch e
        println("reduction ", nameof(typeof(e)))
    end
end
println("hash completed ", hash(10) isa UInt)
`;
for (const tag of ["rc1", "rc2"]) {
  const binary = homedir() + "/.local/opt/julia-1.14.0-" + tag + "/bin/julia";
  for (const checked of [false, true]) {
    const src = (checked ? "Base.Experimental.@make_all_arithmetic_checked\n" : "") + probe;
    console.log(tag, checked ? "macro" : "ordinary");
    const p = Bun.spawnSync([binary, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", "-e", src],
      { cwd: process.env.EVAL_WORK, stdout: "pipe", stderr: "pipe", timeout: 55000, killSignal: "SIGKILL" });
    console.log(p.stdout.toString().trim());
    if (!p.success) console.error(p.stderr.toString().slice(0, 500));
    assert(p.success);
  }
}
