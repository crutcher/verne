import {existsSync} from "node:fs";
import {join} from "node:path";
import {required,read,rows} from "../common";
import {host,replay,same,show,stop} from "../source/sight";
const work=required("EVAL_WORK");
for(const group of process.argv.slice(2)){
  process.env.BOOK=group==="book"?required("BOOK"):join(work,group,"files.json");
  console.log("| Program | Source | Replay | rc2 | Verne recursion | Verne machine |");
  console.log("|---|---|---|---|---|---|");
  let n=0;
  for(const row of await rows()){
    const get=(name:string)=>{
      const path=join(work,group,row.slug,name+".json");
      if(existsSync(path))return JSON.parse(read(path));
    };
    const live=host(get("rc2")),again=replay(get("nf"));
    if(same(live,again))n++;
    const t=get("text");
    const proof=t?.out!==undefined?t:stop(t?.stage??"no check");
    const observations=[proof,again,live,host(get("recursion")),host(get("machine"))];
    console.log("| "+row.slug+" | "+observations.map(show).join(" | ")+" |");
  }
  console.log("\n"+n+" matching completions in replay and rc2.\n");
}
