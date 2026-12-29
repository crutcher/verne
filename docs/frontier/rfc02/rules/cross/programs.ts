// Run these inputs with the same driver as the reduced cases. They
// exercise both a disappearing binder and a changed dependent bound.
import {join,resolve} from "node:path";
import {mkdirSync} from "node:fs";
import {required,save} from "../common";
const dir=join(required("EVAL_WORK"),"programs");
mkdirSync(dir,{recursive:true});
save(join(dir,"files.json"),["P01","P02","U04","U05","U06"].map(id=>({
  slug:id.toLowerCase(),
  file:resolve(import.meta.dir,"../../definition/tools/programs",
    id.startsWith("P")?"applied-types":"union-order",id+".in"),
})));
