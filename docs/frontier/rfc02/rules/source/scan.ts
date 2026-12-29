/**
 * Count possible uses of the forms behind the stops in ../TABLE.md.
 * Run RC2=/path/to/julia bun scan.ts /path/to/main [--files].
 * The Julia child only parses the inputs. No macro expansion or evaluation.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const [root, option] = Bun.argv.slice(2);
if (!root || (option && option !== "--files")) throw Error("Expected a main checkout [--files]");
const dir = join(root, "tests/conformance");
const runs = readdirSync(join(dir, "run")).filter(f => f.endsWith(".jl")).sort();
const rules = readdirSync(join(dir, "unsupported")).filter(f => /^rule_.*\.jl$/.test(f)).sort();
const paths = [...runs.map(f => join(dir, "run", f)), ...rules.map(f => join(dir, "unsupported", f))];

// Julia cannot distinguish T[i] from indexing by syntax. Include a capitalized
// receiver or a type application as an estimate of typed vector literals.
const walk = String.raw`
using Base.Meta: isexpr
function scan!(hits, x, scope=false, loop=false)
    if x isa Symbol
        x in (:NTuple, :Vararg, :eltype, :sum, ://, :NamedTuple) && push!(hits, string(x))
        return
    end
    x isa Expr || return
    h, a = x.head, x.args
    if h in (:incomplete, :error)
        push!(hits, "error")
        return
    end
    h === :quote && return
    if h in (:(=), :function) && !isempty(a)
        lhs = a[1]
        if h === :(=) && isexpr(lhs, :curly)
            push!(hits, "alias")
        end
        param = false
        while isexpr(lhs, :where) || isexpr(lhs, :(::), 2)
            param |= isexpr(lhs, :where)
            lhs = lhs.args[1]
        end
        if isexpr(lhs, :call)
            push!(hits, "method")
            loop && push!(hits, "loop method")
            scope && push!(hits, "closure")
            scope = true
            loop = false
            isexpr(lhs.args[1], :.) && push!(hits, "qualified")
            for arg in lhs.args[2:end]
                isexpr(arg, :kw) && push!(hits, "default")
                isexpr(arg, :parameters) && push!(hits, "keyword")
                isexpr(arg, :kw) && (arg = arg.args[1])
                if isexpr(arg, :(::))
                    push!(hits, "typed")
                    param |= isexpr(arg.args[end], :curly)
                    arg = arg.args[1]
                end
                isexpr(arg, :tuple) && push!(hits, "unpacked")
            end
            param && push!(hits, "signature")
        elseif h === :function && isexpr(lhs, :tuple)
            push!(hits, "closure")
            scope = true
        end
    elseif h === :(->)
        push!(hits, "closure")
        scope = true
        loop = false
    elseif h in (:while, :for)
        loop = true
    elseif h === :try
        push!(hits, "try")
        a[3] !== false && push!(hits, "catch")
        length(a) >= 4 && a[4] !== false && push!(hits, "finally")
    elseif h === :struct
        push!(hits, "struct")
    elseif h === :vect || (h === :ref && (isexpr(a[1], :curly) ||
            (a[1] isa Symbol && occursin(r"^[A-Z]", string(a[1])))))
        push!(hits, "vector")
    elseif h === :tuple && any(e -> isexpr(e, :(=)) || isexpr(e, :parameters), a)
        push!(hits, "named literal")
    elseif h === :call && a[1] in (:print, :println, :show)
        any(e -> isexpr(e, :tuple), a[2:end]) && push!(hits, "print tuple")
    elseif (h === :. && isexpr(a[end], :tuple)) ||
            (h === :call && a[1] isa Symbol && startswith(string(a[1]), ".")) ||
            (startswith(string(h), ".") && endswith(string(h), "="))
        push!(hits, "broadcast")
    end
    for child in a
        scan!(hits, child, scope, loop)
    end
end
for path in ARGS
    hits = Set{String}()
    scan!(hits, Meta.parseall(read(path, String)))
    "error" in hits && (hits = Set(["error"]))
    ("NamedTuple" in hits || "named literal" in hits) && push!(hits, "named")
    println(join(sort!(collect(hits)), ","), ";")
end`;
const output = Bun.spawnSync({
  cmd: [process.env.RC2 || "julia", "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
    "-e", walk, "--", ...paths],
  stderr: "inherit",
});
if (output.exitCode !== 0) throw Error("Julia scan failed");
const lines = output.stdout.toString().trimEnd().split("\n");
if (lines.length !== paths.length || lines.some(s => !s.endsWith(";"))) throw Error("Missing scan rows");
const files = lines.map((line, i) => ({
  path: paths[i].slice(dir.length + 1),
  run: i < runs.length,
  rule: /\/rule_/.test(paths[i].slice(dir.length)),
  hits: new Set(line.slice(0, -1).split(",").filter(Boolean)),
}));

// Map the recorded first stops, independently of the syntax markers.
const stops = new Map<string, string>();
const reasons: [RegExp, string][] = [
  [/^stop lower .*vector/, "vector"],
  [/^stop translate .*struct/, "struct"],
  [/^stop .* (Type\{|Vararg)/, "signature"],
  [/^stop cannot exclude/, "print tuple"],
  [/^stop .*default/, "default"],
  [/^stop lower named tuple/, "named literal"],
  [/^stop lower method with (catch|finally)/, "try"],
  [/^stop lower method with closures/, "closure"],
  [/^stop lower while/, "loop method"],
  [/^stop lower parametric alias/, "alias"],
  [/^stop lower broadcast/, "broadcast"],
  [/^stop image lacks sum/, "sum"],
  [/^stop image lacks \/\//, "//"],
];
for (const row of readFileSync(join(import.meta.dir, "../TABLE.md"), "utf8").split("\n")) {
  const match = row.match(/^\| (\w+) \| .* \| (stop [^|]+) \|$/);
  if (!match) continue;
  const kind = reasons.find(([pattern]) => pattern.test(match[2]))?.[1];
  if (!kind) throw Error("Unclassified text stop " + match[2]);
  stops.set("rule_" + match[1] + ".jl", kind);
}
const book = files.filter(f => f.rule);
if (book.length !== 30 || stops.size !== 25) throw Error("Expected the 30 rules and 25 baseline text stops");
for (const [file, kind] of stops) {
  if (!book.find(f => f.path.endsWith("/" + file))?.hits.has(kind)) throw Error("Check marker for " + file);
}
if (option === "--files") {
  for (const file of files) console.log(file.path, [...file.hits].join(", "));
} else {
  console.log("run", runs.length, "book", book.length, "both", book.filter(f => f.run).length);
  const keys = new Set(files.flatMap(f => [...f.hits]));
  const counts = [...keys].map(key => ({
    key,
    first: [...stops.values()].filter(k => k === key).length,
    book: book.filter(f => f.hits.has(key)).length,
    run: files.filter(f => f.run && f.hits.has(key)).length,
  }));
  console.log("form | first | book | run");
  for (const row of counts.sort((a, b) => b.first - a.first || b.run - a.run || a.key.localeCompare(b.key))) {
    console.log(Object.values(row).join(" | "));
  }
}
