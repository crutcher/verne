
pub sends : (r : Caller) (x : ℕ) →
  let bs = print_int x in
  run 781 (ready r x bs) ≡ (packets bs, active (heap bs) (put_value unit (caller r)))
sends r x =
  let bs = print_int x in
  let h = valid x in
  emit bs h.1 h.2 r x ∙ ap (λ d. (packets d, active (heap bs) (put_value unit (caller r)))) (recover bs h.0)
