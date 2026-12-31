#!/bin/bash
# Checks unicode's, utf8's, lexer's and syntax's specs and lemmas with AnTT alone, without the Rattle compiler.
#
#   tools/shell/spec_check.sh [--no-cache] [--allow-holes]      (SPEC_PROJECT=DIR sets up DIR in place of build/specdev)
#
# It copies them into a standalone AnTT project under build/specdev, with a stand-in for the types
# that Rattle generates from each crate (`Rattle.lexer.types`, `Rattle.syntax.types`): a data type for
# each `pub enum`, a record for each `pub struct`, and the constant tables of each file. The part of Rattle's
# core library that their lemmas use (`Lemmas.Unsafe.Elements`) is copied from the Rattle checkout, with
# the two definitions it imports extracted from the checkout's own sources. The Bazel build is the
# verdict, and this is only a faster loop.

set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/spec_check.sh)
rattle=${RATTLE:-$root/../rattle}
antt=$rattle/rattle/build/cargo/x86_64-unknown-linux-musl/release/antt
project=${SPEC_PROJECT:-$root/build/specdev}

rm -rf "$project/src"
mkdir -p "$project/src/unicode" "$project/src/utf8" "$project/src/lexer" "$project/src/syntax"
cat > "$project/antt-project.json" <<JSON
{"name": "Rattle", "mounts": {"std": "$rattle/antt/lib", "native": "$rattle/antt/lib/native", "text": "$rattle/antt/lib/native-text"}, "native-extensions": ["nat", "char", "string"]}
JSON
printf 'pub mod core\npub mod facts\npub mod unicode\npub mod utf8\npub mod lexer\npub mod syntax\npub mod Try\n' > "$project/src/Lib.antt"

# `Rattle.core`, as much of it as the crates' lemmas use (#235, #591, #761): `Lemmas.Unsafe.Elements`,
# copied from the Rattle checkout, and the two definitions it imports, `Each` and `Steps`, extracted from
# the checkout's sources. So a move of the Rattle pin brings them along, and if Rattle moves or renames
# them, this fails and says where to look. (The core library itself needs Rattle's logic, which AnTT
# alone doesn't load.) `Traits.Cmp` is empty: the lexer's impls import it and use nothing from it, and a
# name used from it would fail the check; a lemma that imports it is left out, below.
core=$project/src/core/specs
mkdir -p "$core/Lemmas/Unsafe" "$core/Sequences" "$core/Traits"
echo 'pub mod specs' > "$project/src/core.antt"
printf 'pub mod Lemmas\npub mod Sequences\npub mod Traits\n' > "$core.antt"
echo 'pub mod Unsafe' > "$core/Lemmas.antt"
echo 'pub mod Elements' > "$core/Lemmas/Unsafe.antt"
echo 'pub mod Array' > "$core/Sequences.antt"
echo 'pub mod Cmp' > "$core/Traits.antt"
echo '-- Made by tools/shell/spec_check.sh: the lexer'"'"'s impls import this module, and use nothing from it.' > "$core/Traits/Cmp.antt"
cp "$rattle/rattle/library/core/specs/Lemmas/Unsafe/Elements.antt" "$core/Lemmas/Unsafe/Elements.antt"
python3 - "$rattle/rattle" "$core/Sequences/Array.antt" <<'PY'
import pathlib, sys
rattle, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])

def block(path, start):
    """The lines of the definition that starts with `start`, to the next blank line."""
    lines = (rattle / path).read_text().split("\n")
    for i, line in enumerate(lines):
        if line.startswith(start):
            j = i
            while j < len(lines) and lines[j].strip():
                j += 1
            return lines, i, lines[i:j]
    sys.exit(f"spec_check.sh: `{start.strip()}` isn't in {rattle / path} any more: Rattle moved it, so this needs updating")

_, _, each = block("logic/generated/src/Logic/Shown.antt", "abbrev pub Each ")
lines, at, steps = block("library/core/specs/Sequences/Array.antt", "  abbrev pub Steps ")
header = next((l for l in reversed(lines[:at]) if l.startswith("mod _")), None)
if header is None:
    sys.exit("spec_check.sh: `Steps`' parameters (`mod _ …`) aren't in Rattle's Array.antt any more")
out.write_text("-- Made by tools/shell/spec_check.sh: `Each` and `Steps`, extracted from the Rattle checkout.\n"
               "from std.List use List, [], ◌∷◌\nfrom std.Logic use Lift\n\n"
               + "\n".join(each) + "\n\n" + header + "\n" + "\n".join(steps) + "\n")
PY
[ -f "$project/Try.antt" ] && cp "$project/Try.antt" "$project/src/Try.antt" || echo '-- Texts to evaluate go here.' > "$project/src/Try.antt"
# Each crate's types, the lexer's first: the parser's may name them.
python3 - "$root" "$project/src" <<'PY'
import contextlib, pathlib, re, sys
root, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
sys.path.insert(0, str(root / "tools" / "python"))
from crate_dirs import crate_dirs
dirs = crate_dirs()
outside = {}
for crate in ("unicode", "utf8", "lexer", "syntax"):
  with open(out / crate / "types.antt", "w") as f, contextlib.redirect_stdout(f):
    src = root / dirs[crate] / "src"
    print("-- Made by tools/shell/spec_check.sh from the crate's source, as Rattle would make it.")
    print("from Prim.Native.Nat use ℕ")
    print("from std.Bool use Bool")
    print("from std.List use List, [], ◌∷◌")
    # Enums are data types and structs are records, each named after its module, in an order in which
    # each comes after the types that it names.
    types = {"bool": "Bool", "u8": "ℕ", "u16": "ℕ", "u32": "ℕ", "u64": "ℕ", "usize": "ℕ", "Vec<u8>": "List ℕ"}
    if outside:
        print("from Rattle.lexer.types use " + ", ".join(sorted(set(outside.values()))))
        types.update(outside)
    items = []
    # A struct with a model is its model to the specs, and an enum that holds one takes it as a type
    # parameter, in the order the enum first names them (`Value IntLiteral Scaled`). So the struct
    # itself gets no record here.
    modelled = set()
    for file in sorted(src.glob("*.rt")):
        modelled |= set(re.findall(r"^impl Model for (\w+) \{", file.read_text(), re.M))
    for file in sorted(src.glob("*.rt")):
        text = file.read_text()
        for name, variants in re.findall(r"^pub enum (\w+) \{(.*?)^\}", text, re.S | re.M):
            cases = [(c, p) for c, p in re.findall(r"^\s*(\w+)(?:\(([\w, ]+)\))?,", variants, re.M)]
            items.append(("data", (name if file.stem == "lib" else f"{file.stem}-{name}"), name, cases))
        for name, fields in re.findall(r"^pub struct (\w+) \{(.*?)^\}", text, re.S | re.M):
            if name not in modelled:
                items.append(("record", (name if file.stem == "lib" else f"{file.stem}-{name}"), name, re.findall(r"^\s*pub (\w+): ([\w<>]+),", fields, re.M)))
    local = {**outside, **{short: full for _, full, short, _ in items}}
    if crate == "lexer":
        outside = {short: full for _, full, short, _ in items}
    done = set(types)
    while items:
        for item in items:
            kind, full, short, parts = item
            needs = {re.sub(r"^Vec<(.*)>$", r"\1", x.strip()) for _, t in parts if t for x in t.split(",")} - modelled
            if needs <= done | {""}:
                if kind == "data":
                    params = []
                    for _, payload in parts:
                        for x in (payload.split(",") if payload else []):
                            if x.strip() in modelled and x.strip() not in params:
                                params.append(x.strip())
                    head = full + "".join(" " + q for q in params)
                    print(f"pub data {full}" + (" (" + " ".join(params) + " : Type 0)" if params else "") + " : Type 0 where")
                    for case, payload in parts:
                        args = "".join((x.strip() if x.strip() in modelled else (types.get(x.strip()) or local[x.strip()])) + " → "
                                       for x in payload.split(",")) if payload else ""
                        print(f"  {case} : {args}{head}")
                else:
                    print(f"pub record {full} : Type 0 where")
                    for field, ty in parts:
                        inner = re.fullmatch(r"Vec<(.*)>", ty)
                        name = types.get(ty) or (("List " + (types.get(inner.group(1)) or local[inner.group(1)])) if inner else local[ty])
                        print(f"  pub {field} : {name}")
                done.add(short)
                types[short] = full
                items.remove(item)
                break
        else:
            raise SystemExit(f"can't order the types: {[i[1] for i in items]}")
    for file in sorted(src.glob("*.rt")):
        for name, items in re.findall(r"^pub const (\w+): \[u(?:8|32); \d+\] = \[(.*?)\];", file.read_text(), re.S | re.M):
            numbers = ", ".join(re.findall(r"(?<![/\w])\d+", re.sub(r"//.*", "", items)))
            print(f"abbrev pub {file.stem}-{name} : List ℕ")
            print(f"{file.stem}-{name} = [ {numbers} ]")
PY
# A lemma that leans on a part of Rattle's own library (`Rattle.core`, `RattleGenerated`) that isn't set
# up above can't be checked by AnTT alone: `leave_out LEMMAS LABEL` leaves it out of the directory LEMMAS
# (and its index LEMMAS.antt), and says so when LABEL is given. The specs, which the spec tools evaluate,
# don't need the lemmas; Bazel checks them. So is a lemma that uses one left out, in this crate or one
# before it (`gone`, #778), until none is left to leave out.
gone=""
# The parts of `Rattle.core` set up above: a lemma that imports only these stays.
provided='^(from|use) Rattle\.core\.specs\.(Lemmas\.Unsafe\.Elements|Sequences\.Array) '
leave_out() {
  local lemmas=$1 label=${2:-} pattern lemma name left
  while true; do
    pattern='^(from|use) (Rattle\.core\.|RattleGenerated)'
    [ -n "$gone" ] && pattern="$pattern|Lemmas\.(${gone#|})( |$)"
    left=""
    for lemma in "$lemmas"/*.antt; do
      [ -e "$lemma" ] || continue
      if [ -n "$(grep -E "$pattern" "$lemma" | grep -vE "$provided")" ]; then
        name=$(basename "$lemma" .antt)
        rm "$lemma"
        sed -i "/^pub mod $name\$/d" "$lemmas.antt"
        [ -z "$label" ] || echo "note: $label's lemmas/$name.antt is left out: it uses Rattle's core library, or a lemma that does (Bazel checks it)"
        left="$left|$name"
        gone="$gone|$name"
      fi
    done
    [ -z "$left" ] && break
  done
}

# The facts crate's lemmas, first: the others import them (`Rattle.facts.specs.Lemmas`).
mkdir -p "$project/src/facts/specs"
printf 'pub mod specs\n' > "$project/src/facts.antt"
printf 'pub mod Lemmas\n' > "$project/src/facts/specs.antt"
facts="$root/$(bun "$root/tools/typescript/src/crate_dirs.ts" facts)"
cp -r "$facts/lemmas" "$project/src/facts/specs/Lemmas"
cp "$facts/specs/Lemmas.antt" "$project/src/facts/specs/Lemmas.antt"
leave_out "$project/src/facts/specs/Lemmas"

for crate in unicode utf8 lexer syntax; do
  printf 'pub mod types\npub mod specs\n' > "$project/src/$crate.antt"
  cp -r "$root/$(bun "$root/tools/typescript/src/crate_dirs.ts" "$crate")/specs" "$project/src/$crate/specs"
  mv "$project/src/$crate/specs/Lib.antt" "$project/src/$crate/specs.antt"
  # `Impls.antt` holds a crate's trait impls' specs. Rattle finds it by its name, so no `mod` line lists
  # it; AnTT alone needs one (#591).
  [ ! -f "$project/src/$crate/specs/Impls.antt" ] || echo 'pub mod Impls' >> "$project/src/$crate/specs.antt"
  # `Allows.antt` is the crate's limits (#950), in Rattle's own vocabulary (`RattleDescriptions`), which
  # only the Rattle compiler has: the spec tools leave it out.
  rm -f "$project/src/$crate/specs/Allows.antt"
  sed -i '/^pub mod Allows$/d' "$project/src/$crate/specs.antt"
  # A crate without lemmas (`unicode`) has no `lemmas/` to copy.
  lemmas="$root/$(bun "$root/tools/typescript/src/crate_dirs.ts" "$crate")/lemmas"
  [ -d "$lemmas" ] && cp -r "$lemmas" "$project/src/$crate/specs/Lemmas"
  leave_out "$project/src/$crate/specs/Lemmas" "$crate"
done

cd "$project"
status=0
ANTT_CACHE_DIR=$project/cache "$antt" check "$@" src 2>&1 | sed -E "s#src/(unicode|lexer|syntax)/#\1/#g" || status=${PIPESTATUS[0]}
echo "exit $status"
exit "$status"
