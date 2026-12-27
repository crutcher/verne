# Certify the measured decision at each additional site, including every miss.
function corpus_header(io)
    println(io,"""from std.List use [], ◌∷◌
from std.Path use refl, ◌≡◌
from std.Option use none
use julia.Known as K
from julia.Rows use tuple_of, int
from julia.State use bits
from unknown.Common use moved
from own.Inputs use f10, args10, guard10, guard110
from own.Pair use fast
from own.Compare use Agree
use own.Guard as G
use own.Window as W""")
end

function certify(io, guard, t, j, xs, hit)
    bs = "[ " * join([Int.(codeunits(xs[1])); 0],", ") * " ]"
    if t.i == 10
        idx = reinterpret(UInt,xs[2])
        src = "(W.source $bs $idx)"
        alt = "(G.fill args10 $bs (fast f10 (W.args $idx) guard$guard))"
        n, m = 728, guard == 10 ? 23 : 25
    else
        src, alt = "(G.source $bs)", "(G.gate $bs)"
        n, m = 734, 29
    end
    label = "g$(guard)_site$j"
    if hit
        v = t.f(xs...)
        answer = t.i == 10 ?
            "(tuple_of [ K.Char, K.Int64 ] [ bits K.Char $(reinterpret(UInt32,v[1])), int $(v[2]) ])" :
            "(int $v)"
        println(io,"\npub hit_$label : Agree (moved $n $src) (moved $m $alt) $answer")
        println(io,"hit_$label = (refl, refl, refl)")
        println(io,"pub live_$label : (moved 600 $src).over ≡ none\nlive_$label = refl")
    else
        println(io,"\npub miss_$label : G.Miss $src (moved $m $alt)")
        println(io,"miss_$label = (refl, refl)")
    end
end
