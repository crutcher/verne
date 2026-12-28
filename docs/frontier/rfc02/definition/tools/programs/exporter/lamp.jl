# Two runs undo each other. The programs around it change nothing, but would start from another state.
module Batch
const lamp = Ref(false)
end
t001() = !Batch.lamp[]
t002() = (Batch.lamp[] = !Batch.lamp[])
t003() = !Batch.lamp[]
