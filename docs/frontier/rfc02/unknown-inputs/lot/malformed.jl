# No control-flow split. Include each reason for rejecting the word.
t001() = Base.ismalformed('A')
t002() = Base.ismalformed('λ')
t003() = Base.ismalformed('\x80')
t004() = Base.ismalformed('\xff')
t005() = Base.ismalformed('\xc0')
t006() = Base.ismalformed(reinterpret(Char, 0x41000001))
