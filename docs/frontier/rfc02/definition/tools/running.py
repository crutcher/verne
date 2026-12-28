"""What compare.py and ../../yardstick share: the module that plays an image's programs in the checker, and how to read what comes back."""
import re

RUNNER = '''from Prim.Native.Nat use ℕ, suc, zero, ◌%%◌, ◌*◌
from native.Bool use eqb, leb
from std.Bool use Bool, cond, false, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from julia.State use
    Cell, Datum, Ending, Request, State, Text, Ty, Val, Vals, answers, bytes, clock, empty, entropy, event, every, exits, gap, more, named, number, only, quiet, read,
    ref, returned, stops, struct, system, type, typ, uncaught, union, unsupported, write
from julia.Known use String
from julia.Types use alike, field_types, given, isa_type, same_ty, same_val
from julia.Lists use all_of, join, len, nth, same
from julia.Maps use get, same_ref
from julia.Choice use ours
from julia.Rows use Choice, Judge, Verdict, holds, nobody, unsettled
from julia.Run use booted
from julia.Step use move
from julia.Meaning use view
from julia.Driven use asked
from julia.Host use Host, clean, refused, serve
from many.%(name)sImage use calls, image, leavers, throws, without_method
%(lowerings)s
-- ---- The judge: ours. But where it finds no method, the image may only lack it. There is none if rc1 has said so, or if the image has one that is
-- younger than the world that was asked about, for it has all that match.

abbrev same_all : List Ty → List Val → Bool
same_all [] [] = true
same_all (t ∷ ts) (typ u ∷ us) = same_ty t u && same_all ts us
same_all _ _ = false

abbrev among : List Ty → List Ty → Bool
among ts [] = false
among ts (named n us ∷ l) = same_all ts (given us) || among ts l
among ts (_ ∷ l) = among ts l

-- something of a type that the program has made while it ran, or that type itself: all its methods are here
abbrev is_made : Ty → Bool
is_made (every v t) = is_made t
is_made (named n ps) = leb (len image.defs.types) n
is_made t = false

abbrev made_here : List Ty → Bool
made_here (type (typ t) ∷ ts) = is_made t
made_here (only (typ t) ∷ ts) = is_made t
made_here (t ∷ ts) = is_made t
made_here [] = false

abbrev found : Choice → Bool
found nobody = false
found (unsettled why) = false
found c = true

abbrev careful : Judge
careful = record ours { choose = λ D w ts. elim (ours.choose D w ts) [
    nobody ↦ cond (among ts without_method || made_here ts || leb (suc w) (len D.events) && found (ours.choose D (len D.events) ts)) nobody (unsettled MISSING)
  | c ↦ c
  ] }
  where
    MISSING : Text
    MISSING = %(missing)s

-- ---- The host: it takes what is written, has nothing to read, a clock that goes on by a second each time, and no other news. Files are in
-- julia.Host: a clean folder in memory for each program.

abbrev host : ℕ → Request → Datum
host k (write fd bs) = number (len bs)
host k (read fd n) = bytes []
host k clock = number (1000000000 * suc k)
host k (entropy n) = bytes (all_of n 7)
host k event = number 0
host k (system x ds) = number (cond (same x %(time)s) %(now)d 0)

-- Moves of the one thread, till it's over: how many were left, how often it asked, what it wrote to the streams 1 and 2, the last word first, and the state
abbrev play : ℕ → ℕ → List Text → List Text → State → Host → ℕ × List Text × List Text × State
play zero k out err s h = (0, out, err, s)
play (suc n) k out err s h = elim s.over [
    some e ↦ (suc n, out, err, s)
  | none ↦ elim (asked (view s)) [
      some q ↦ elim (serve (host k) h q) [
        none ↦ (suc n, out, err, record s { over = some (stops (unsupported (refused h q))) })
      | some (a, h) ↦ let after = move careful 0 (answers a) s in elim q [
          write fd bs ↦ cond (leb fd 1) (play n (suc k) (bs ∷ out) err after h)
            (cond (eqb fd 2) (play n (suc k) out (bs ∷ err) after h) (play n (suc k) out err after h))
        | _ ↦ play n (suc k) out err after h
        ]
      ]
    | none ↦ play n k out err (move careful 0 quiet s) h
    ]
  ]

-- the outside of one program, with what the lowerer said when it ran
abbrev host_of : Val → Host
host_of f = clean (of_program lowerings)
  where
    of_program : List (Val × ℕ × ℕ × Val) → List (ℕ × ℕ × Val)
    of_program [] = []
    of_program ((g, m, ed, v) ∷ ls) = cond (same_val f g) ((m, ed, v) ∷ of_program ls) (of_program ls)

abbrev all_said : List Text → Text → Text
all_said [] x = x
all_said (y ∷ ys) x = all_said ys (join y x)

-- ---- Is it what rc1 says? Strings are compared by their letters, and an expected gap is what can't be compared.

abbrev letters : List Cell → List Cell → Bool
letters [] [] = true
letters (some v ∷ a) (some w ∷ b) = same_val v w && letters a b
letters _ _ = false

abbrev same_string : State → Val → Val → Bool
same_string s (ref t r) (ref u q) = same_ty t u && (same_ref r q || (alike String t && elim (get r s.heap) [
    some a ↦ elim (get q s.heap) [ some b ↦ letters a.cells b.cells | none ↦ false ]
  | none ↦ false
  ]))
same_string s v w = same_val v w

-- A type that the program makes as it runs is a new declaration, while what's expected names the image's, which was made when rc1 ran the program.
-- They are the same if they have the same name in the same module.
abbrev same_decl : State → ℕ → ℕ → Bool
same_decl s n m = leb (len image.defs.types) n && elim (nth s.defs.types n) [
    some a ↦ elim (nth s.defs.types m) [ some b ↦ same a.name b.name && eqb a.home b.home | none ↦ false ]
  | none ↦ false
  ]

abbrev mutual
  same_type : State → Ty → Ty → Bool
  same_type s (named n ps) (named m qs) = (eqb n m || same_decl s n m) && same_params s ps qs
  same_type s (union a b) (union c d) = same_type s a c && same_type s b d
  same_type s t u = same_ty t u

  same_params : State → Vals → Vals → Bool
  same_params s (more (typ t) ps) (more (typ u) qs) = same_type s t u && same_params s ps qs
  same_params s (more v ps) (more w qs) = same_val v w && same_params s ps qs
  same_params s (gap ps) (gap qs) = same_params s ps qs
  same_params s empty empty = true
  same_params s ps qs = false

abbrev mutual
  as_expected : State → Val → Val → Bool
  as_expected s (struct t vs) (struct u ws) = same_type s t u && all_expected s vs ws
  as_expected s (typ t) (typ u) = same_type s t u
  as_expected s v w = same_string s v w

  all_expected : State → Vals → Vals → Bool
  all_expected s (more v vs) (more w ws) = as_expected s v w && all_expected s vs ws
  all_expected s (more v vs) (gap ws) = all_expected s vs ws
  all_expected s (gap vs) (gap ws) = all_expected s vs ws
  all_expected s empty empty = true
  all_expected s vs ws = false

abbrev from_cells : List Cell → Vals
from_cells [] = empty
from_cells (some v ∷ cs) = more v (from_cells cs)
from_cells (none ∷ cs) = gap (from_cells cs)

abbrev right : State → Ending → Val → Bool
right s (returned v) w = as_expected s v w
right s _ w = false

-- An expected exception leaves out what can't be compared, such as a world. So whatever it leaves out, each field has to have the type that its struct declares.
abbrev is_yes : Verdict → Bool
is_yes holds = true
is_yes v = false

abbrev all_typed : State → List Ty → Vals → Bool
all_typed s (t ∷ ts) (more v vs) = is_yes (ours.sub s.defs (isa_type v) t) && all_typed s ts vs
all_typed s (t ∷ ts) (gap vs) = all_typed s ts vs
all_typed s [] (more v vs) = false
all_typed s ts vs = true

abbrev thrown : State → Ending → Val → Bool
thrown s (uncaught (ref t r)) (struct u ws) = same_ty t u && elim (get r s.heap) [ some o ↦ all_typed s (field_types s.defs t) (from_cells o.cells) && all_expected s (from_cells o.cells) ws | none ↦ false ]
thrown s (uncaught (struct t vs)) (struct u ws) = same_type s t u && all_typed s (field_types s.defs t) vs && all_expected s vs ws
thrown s (uncaught v) w = as_expected s v w
thrown s _ w = false

-- 1 as in rc1, 2 it ends otherwise, 3 it isn't over, 4 it writes otherwise, 0 there's no such program; how many moves were left; the ending; what it wrote
abbrev Report : Type 0
Report = ℕ × ℕ × Option Ending × Text × Text

abbrev left : State → Ending → ℕ → Bool
left s (exits n) m = eqb (n %% 256) m  -- the system keeps no more of it
left s _ m = false

abbrev report : {A : Type 0} → (State → Ending → A → Bool) → Option (Val × A × List ℕ × List ℕ) → Report
report is none = (0, 0, none, [], [])
report is (some (f, v, out, err)) = told (play %(moves)d 0 [] [] (booted image f []) (host_of f))
  where
    told : ℕ × List Text × List Text × State → Report
    told (n, o, e, s) = elim s.over [
        none ↦ (3, n, none, all_said o [], all_said e [])
      | some x ↦ cond (is s x v)
          (cond (same (all_said o []) out && same (all_said e []) err) (1, n, none, [], []) (4, n, some x, all_said o [], all_said e []))
          (2, n, some x, all_said o [], all_said e [])
      ]
'''

def lowerings(name, s):    # An image has these only if a program of it asks the lowerer. `name` is the module of the image, and `s` its text.
    return f"from many.{name} use lowerings\n" if "\nabbrev pub lowerings :" in s else "\nabbrev lowerings : List (Val × ℕ × ℕ × Val)\nlowerings = []\n"

def readable(t):         # lists of byte numbers as text, the rest on one line
    t = re.sub(r"\s+", " ", t)
    def text(m):
        ns = [int(x) for x in re.findall(r"\d+", m.group(0))]
        return '"' + bytes(n % 256 for n in ns).decode("utf8", "replace") + '"' if ns and all(9 <= n < 256 for n in ns) else m.group(0)
    return re.sub(r"\((?:\d+ ∷ )+\[\]\)", text, t)

def listed(s, part):     # the notes of a list in the image: number -> program
    i = s.index("\n%s = [" % part); t = s[i:]; t = t[:t.index("\n]")] if not t.startswith("\n%s = []" % part) else ""
    return len(re.findall(r"\n  \(", t)), dict((int(a), b) for a, b in re.findall(r"--  ?(\d+) ([tx]\d+.*)", t))
