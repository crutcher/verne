// The examples enter hand-written frames in the definition's SumImage.
import {cpSync} from "node:fs";
import {check, definition, project, scratch} from "../check-experiment";
project("own",scratch,{julia:definition});
cpSync(import.meta.dir + "/src",scratch + "/src",{recursive:true});
check(scratch);
