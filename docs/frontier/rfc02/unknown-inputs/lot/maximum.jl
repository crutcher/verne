# Char iteration returns the character as-is, including invalid bytes.
t001() = maximum('a')
t002() = maximum('λ')
t003() = maximum(reinterpret(Char, 0x41000001))
t004() = maximum(reinterpret(Char, 0xffffffff))
