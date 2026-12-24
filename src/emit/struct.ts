import type { mut } from "@platform/core";
import type { TypeId } from "@types/type-rows";
import type { Link } from "./link.js";

// The struct of a class, a record or a union with its functions, or the table of an interface.
export function writeStruct(link: mut<Link>, type: TypeId): void {
    link.refuse("a struct");
}
