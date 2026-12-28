  # Change only the statements in temporary copies. Each claim must fail
  # in its own proof. The listings and executable programs stay unchanged.
  mistake '4,099 words already give eight leaves' Schedule \
    '4100 ≤ e - b → e - b ≤ 8192' '4099 ≤ e - b → e - b ≤ 8192' Schedule eight
  mistake 'the serial leaf consumes the exclusive upper endpoint' SerialCode \
    'result c b e ≡ prefix b (e - b - 1)' 'result c b e ≡ prefix b (e - b)' SerialCode exact
  mistake 'the native odd remainder leaves every prefix unchanged' EightHost \
    'acc host (after host 385 s) ≡ pre c k' 'acc host (after host 385 s) ≡ pre c (k - 1)' EightHost odd
  mistake 'one masked add suffices for two extra words' EightTail \
    'e ≤ b + q + 1 → (u : Bool)' 'e ≤ b + q + 2 → (u : Bool)' EightTail extend
  mistake 'the join can group the first and third lanes together' EightTail \
    'run v (plus (join4 a b c d) (join4 e f g h))' 'run v (plus (join4 a c b d) (join4 e f g h))' EightTail ordered
  mistake 'the wrapper returns every NaN payload unchanged' Entry \
    'resume c a n 48 z ≡ ret (fix z)' 'resume c a n 48 z ≡ ret z' Entry returned
  mistake 'the first packed half-lap consumes eight words per lane' TileLap \
    'Live b k s → Lanes b (k + 4) (after 208 s)' 'Live b k s → Lanes b (k + 8) (after 208 s)' TileLap front
  mistake 'both packed calls start at the first word' PackedEntry \
    'first n ≡ cond (eqb n 16384) (join 71 8192 0 saved)' 'first n ≡ cond (eqb n 16384) (join 71 0 0 saved)' PackedEntry begin
