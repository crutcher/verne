// Export table_unpack from Julia, and check that it returns normally for every Int32. marks/VERDICTS.tsv cites this proof.
import {cpSync, writeFileSync} from "node:fs";
import {check, definition, julia, library, project, root, scratch} from "../check-experiment";

const images = scratch + "/images";
const unknown = scratch + "/unknown";
const proof = scratch + "/proof";
cpSync(root + "/unknown-inputs/src", unknown + "/src", {recursive:true});
project("unknown",unknown,{julia:definition});
cpSync(definition, images, {recursive:true});
project("images",images,{julia:definition});
const input = scratch + "/base.jl";
writeFileSync(input, "# Use Base in the unmodified world.\n");
julia(images, images + "/tools/export.jl", input, "Base.Math.table_unpack(Int32(-1))", "Draw08");
writeFileSync(images + "/src/Lib.antt", "pub mod Draw08\n");
project("own",proof,{julia:definition,images,unknown});
cpSync(import.meta.dir + "/src",proof + "/src",{recursive:true});
library(proof);
check(proof);
