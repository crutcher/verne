import {julia,rc1,rc2} from "../study";
for (const bin of [rc1,rc2]) julia(import.meta.dir,"cases.jl",bin);
