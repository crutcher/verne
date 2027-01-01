# The options that a program sees in `Base.JLOptions()`, as the list OPTIONS in src/Options.antt. Julia has to be started as the reference is:
#     julia -O1 --startup-file=no --threads=1 -C x86-64 tools/options.jl > src/Options.antt
# A pointer to a text is `text_of` the field: it isn't null, and its letters (paths on this machine) are not in the definition. Two runs that differ
# only in the file they run give the same list, but for `program_file`, which is a text in both.
const o = Base.JLOptions()
function row(f)
    v = getfield(o, f)
    v isa Ptr || return string("value ", v isa Signed ? Int(reinterpret(unsigned(typeof(v)), v)) : Int(v))
    v == C_NULL ? "null" : string("text_of \"", f, "\"")
end
print("""
-- Written by tools/options.jl from Julia $VERSION, started with -O1 --startup-file=no --threads=1 -C x86-64 and a file. Another command line has other options.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from text.TextBytes use bytes
from julia.State use Text

pub data Setting : Type 0 where
  value : ℕ → Setting
  null : Setting
  text_of : Text → Setting  -- a pointer to a C string, by the field's name: not null, and what it says isn't known here

abbrev pub OPTIONS : List Setting
OPTIONS =
""")
fs = fieldnames(Base.JLOptions)
for (i, f) in enumerate(fs)
    s = replace(row(f), r"\"(.*)\"" => s"(bytes \"\1\")")
    println(i == 1 ? "    " : "  ∷ ", s, "  -- ", f)
end
println("  ∷ []")
