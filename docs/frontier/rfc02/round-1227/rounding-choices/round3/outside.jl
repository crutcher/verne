# All corrected Boolean lines from the screen, in source order.
# Keep the source's result, including false. Drop only the print around U024.
t001() = isreal(5.)                                  # D0218:1
t002() = isreal(1 - 3im)                             # D0218:3
t003() = isreal(Inf + 0im)                           # D0218:5
t004() = 0.1 + 1e-10 ≈ 0.1                          # D0307:7
t005() = 1e-10 ≈ 0                                  # D0307:9
t006() = nextfloat(-Inf32) == -floatmax(Float32)     # D0348:11
t007() = ℯ^(im)π ≈ -1                               # D0463:5
t008() = iszero(0.0)                                 # D0512:1
t009() = signbit(5.5)                                # D0515:5
t010() = signbit(-4.1)                               # D0515:7
t011() = 0.0 == -0.0                                 # D0530:5
t012() = isequal(0.0, -0.0)                          # D0530:7
t013() = isequal(1, 1.0)                             # U024:4
