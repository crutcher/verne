// Keep these follow-ups apart from the signatures chosen in advance.
import { question } from "./proof";

export function pairs() {
  const args = ["Int64", "UInt8", "Bool", "Char"];
  return ["!=", ">", ">="].flatMap(op => args.flatMap(first =>
    args.map(second => question(op, first + " " + second))));
}

export function searches() {
  return ["findfirst", "findlast", "Base._findfirst_loop", "Base._findlast_loop"].map(name =>
    question(name, "typeof(!) Tuple{Bool,Bool}"));
}
