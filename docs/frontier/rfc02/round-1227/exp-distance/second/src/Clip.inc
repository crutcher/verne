-- If the exact target is at least one, clipping a tiny undershoot
-- to one preserves the rounding and can only improve the error.
abbrev guard : ℚ
guard = 99999999999999999 // 100000000000000000

unit : (fl binary64 guard ≡ nat 1) × (fl binary64 (nat 1) ≡ nat 1)
unfolding tests fl RattleFloats.Value.grid_of
unit = (≤_antisymm _ _ tt tt, ≤_antisymm _ _ tt tt)

clip : (e : ℕ) (p : ℚ) (y : ℝ) → N.◌≤◌ 2 e → rat p - y ≤± delta * y →
    9 // 10 ≤q p → p ≤q 21 // 10 → (e ≡ 2 → whole 1 ≤ y) →
    (q : ℚ) × (9 // 10 ≤q q) × (q ≤q 21 // 10) × (fl binary64 p ≡ fl binary64 q)
      × (rat q - y ≤± delta * y) × (e ≡ 2 → nat 1 ≤q q)
clip e p y min near lo hi enough = elim (dec_le 3 e) [
  | yes big ↦ (p, lo, hi, refl, near, λ is. absurd (omega only (is, big)))
  | no small ↦ elim (≤_dec (nat 1) p) [
      | inl full ↦ (p, lo, hi, refl, near, λ _. full)
      | inr low_p ↦
          let lower = enough (omega (min, lt_of_not-le small)) in
          let above : guard ≤q p = rat_reflects guard p (lin (lower & near) (reify atom) unfold follows in tt) in
          let below : p ≤q nat 1 = Q.lin low_p (reify atom) unfold follows in tt in
          let same : fl binary64 p ≡ fl binary64 (nat 1) =
            Q.lin (unit & fl_mono binary64 _ _ above & fl_mono binary64 _ _ below)
              (reify atom) unfold follows in tt in
          (nat 1, Q.lin tt (reify atom) unfold follows in tt, Q.lin tt (reify atom) unfold follows in tt,
           same, lin (lower & near & rat_mono _ _ below) (reify atom) unfold follows in tt,
           λ _. Q.lin tt (reify atom) unfold follows in tt)
    ]
]
