# A quadratic calibration at a nominal zero. All inputs are Float64.
coefficients() = (0.1, 3.0, (0.1 + 0.2) / 3.0, -(0.1 * 0.4))

# Keep these callers separate so they see the numbers as arguments.
positive(x, a, b, c) = evalpoly(x, (c, b, a)) > 0.0
@noinline alone(x, a, b, c) = positive(x, a, b, c)
@noinline diagnostic(x, a, b, c) = (positive(x, a, b, c), x*a)

# Expand this quadratic and require one rounding at just one call.
pin_inner(x, a, b, c) = muladd(x, fma(x, a, b), c) > 0.0
pin_outer(x, a, b, c) = fma(x, muladd(x, a, b), c) > 0.0
@noinline fixed(x, a, b, c) = pin_inner(x, a, b, c)
@noinline fixed_diagnostic(x, a, b, c) = (pin_inner(x, a, b, c), x*a)

# The exporter takes numbered calls. The observation is only the Bool.
t001() = alone(coefficients()...)
t002() = fixed(coefficients()...)
t003() = pin_outer(coefficients()...)
t004() = diagnostic(coefficients()...)[1]
t005() = fixed_diagnostic(coefficients()...)[1]

# To reproduce the other observation, specify both operations.
retain(x, a, b, c) = fma(x, x*a + b, c) > 0.0
@noinline retained(x, a, b, c) = retain(x, a, b, c)
@noinline retained_diagnostic(x, a, b, c) = (retain(x, a, b, c), x*a)

t006() = retained(coefficients()...)
t007() = retained_diagnostic(coefficients()...)[1]
