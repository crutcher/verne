# Trial for the five-byte case of ticket 14. The two budgets, guard,
# postcondition and direction of a miss come from the previous proof.
# Only the pair of stopping places comes from each concrete probe.
raw = read(only(ARGS), String)
stops = [(parse(Int,m[1]),parse(Int,m[2])) for m in eachmatch(r"\((\d+), (\d+)\)",raw)]
@assert length(stops) == 5
filter!(!=((0,0)),stops)
sort!(unique!(stops))
println("""pub five : (a b c d e : ℕ) → Valid [ a, b, c, d, e, 0 ]
five a b c d e =
  let bs = [ a, b, c, d, e, 0 ] in
  let s0 = source bs in
  let t0 = gate bs in
  let P = Decision s0 in""")
function tree(stops)
    i = j = 0
    for (k,(u,v)) in enumerate(stops)
        @assert i < u < 734 && j < v < 29
        x, y = u-i, v-j
        # The underscore is inferred by AnTT. Both equalities, including
        # the bits and all the rest of the two states, must check by refl.
        indent = "  "^k
        println(indent,"split P s$i t$j $x $y $(734-u) $(29-v) _ refl refl (false, (refl, refl)) (")
        if k < length(stops)
            println(indent,"  let s$u = put (moved $x s$i) false in")
            println(indent,"  let t$v = put (moved $y t$j) false in")
        end
        i,j = u,v
    end
    println("  "^(length(stops)+1),"(true, (refl, refl, refl))",")"^length(stops))
end
tree(stops)
