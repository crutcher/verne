# Unchanged neighbours must not be reported on a contaminated start.
module Batch
const lamp = Ref(false)
end
t001() = !Batch.lamp[]
t002() = (Batch.lamp[] = !Batch.lamp[])
t003() = !Batch.lamp[]
