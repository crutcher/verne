# Query a binding even if it has no value. An export alone can be ambiguous in an image.
module Panel
public flag, pending, Δ, var"#hidden", Flag, @visible
export shown, reserved
const flag = 2
const Δ = 3
const var"#hidden" = 4
const Flag = nothing
macro visible() end
const shown = true
const secret = 1
end
module Window
using ..Panel
import ..Panel: flag
public shown
end
t001() = println(Base.ispublic(Panel, :flag))
t002() = println(Base.ispublic(Panel, :pending))
t003() = println(Base.ispublic(Panel, :secret))
t004() = println(Base.ispublic(Panel, :missing))
t005() = println(Base.ispublic(Panel, :Δ))
t006() = println(Base.ispublic(Panel, Symbol("#hidden")))
t007() = println(Base.ispublic(Panel, Symbol("@visible")))
t008() = println(Base.ispublic(Panel, :Flag))
t009() = println(Base.ispublic(Panel, :FLAG))
t010() = println(Base.ispublic(Panel, :shown))
t011() = println(Base.ispublic(Panel, :reserved))
t012() = println(Base.ispublic(Window, :flag))
t013() = println(Base.ispublic(Window, :shown))
t014() = println(Base.ispublic(Window, :Δ))
t015() = println(Base.ispublic(Panel, :sin))
t016() = println(Base.ispublic(Main, :Panel))
t017() = println(Base.ispublic(Base, :sin))
t018() = println(Base.ispublic(Panel, Symbol("")))
t019() = println(ccall(:jl_module_public_p, Cint, (Any, Any), Panel, :flag))
t020() = println(Base.ispublic(Panel, :Flag), Base.isexported(Panel, :Flag))
