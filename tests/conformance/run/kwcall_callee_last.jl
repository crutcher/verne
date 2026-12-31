# rc2 reads the callee last. Verne reports the undefined name before any argument prints (#3596, case 0015).
nope(print(1); x = print(2))
