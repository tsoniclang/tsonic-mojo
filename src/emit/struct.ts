// Structure only: every kind of struct is a stub, named by its function.
// Owns: the struct of a class, a record, a union and a table, with their functions `__init__`, `release`, `__deinit__`, `arm_n`, `lent`.
// Not here: the fields and forms (`layout/class`, `layout/union`, `layout/view`), the bodies of methods and constructors (`emit/body`).
// Design: LLD 02 sections 3 and 4, LLD 03 sections 7 and 9, LLD 04 section 7. tsonic-js has no such file: JavaScript needs no declaration of an
// object. Its closest part is src/emit/cleanup.ts, the release function of a type.
// Steps: 1. `ofFields` without a release: `StructItem` with `StructForm` and one `StructField` for each field of `fieldRun`; 2. its functions
// `copy` and `release` (the hook first, then the fields from the last to the first, `releases` of `Cleanup`); 3. constructors: a body whose
// `source.object` is not null is an `__init__`, further ones take `Which[n]`; 4. `ofUnion`; 5. `ofTable`; 6. types that contain
// themselves (`runtime/block`, `Releases`).
// Proved by: classes/*, records/*, unions/*, failure/releases*, ownership/*.
import type { mut } from "@platform/core";
import { kindInterface, kindUnion } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import type { Link } from "./link.js";

// struct Point(Copyable, Movable): fields, copies, release
function ofFields(link: mut<Link>, type: TypeId): void { link.refuse("struct.ofFields"); }

// struct Union_3: words, tag, one constructor and one `arm_n` for each arm, `lent`, the release by its tag
function ofUnion(link: mut<Link>, type: TypeId): void { link.refuse("struct.ofUnion"); }

// struct Shape_table: one field with the type of a function for each requirement, and `give`
function ofTable(link: mut<Link>, type: TypeId): void { link.refuse("struct.ofTable"); }

// The struct of a type of the program.
export function writeStruct(link: mut<Link>, type: TypeId): void {
    const kind = link.program.types.kind(type);
    if (kind.same(kindInterface)) return ofTable(link, type);
    if (kind.same(kindUnion)) return ofUnion(link, type);
    ofFields(link, type);
}
