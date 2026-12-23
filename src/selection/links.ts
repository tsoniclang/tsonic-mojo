import type { Id } from "@base/id";
import type { IdList } from "@base/id-list";
import { TextIndex } from "@base/text-index";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { ExternalId, ExternalKey } from "@core/key";
import type { Origin } from "@core/origin";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import { concat } from "../platform/format.js";
import { codeLink, MojoDiagnostic, siteOf } from "./diagnostic.js";

// The function of Mojo behind a function without a body. `module` is a path of names with points between them.
export class FunctionLink implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string) {
        this.module = module;
        this.name = name;
    }
}

// The links that the caller gives, by the id of the function.
export class SuppliedLinks {
    private ids: TextIndex;
    private rows: List<FunctionLink>;
    // The first id that has two links.
    private double: string | null;

    constructor() {
        this.ids = new TextIndex(0xffff_fff0);
        this.rows = createList<FunctionLink>();
        this.double = null;
    }

    add(this: mut<SuppliedLinks>, id: string, link: FunctionLink): void {
        const position = this.ids.intern(id);
        if (position === null) throw new Error("Too many links");
        if (position === rowCount(this.rows)) appendRow(this.rows, link);
        else if (this.double === null) this.double = id;
    }

    find(id: string): FunctionLink | null {
        const position = this.ids.lookup(id);
        return position === null ? null : rowAt(this.rows, position);
    }

    repeated(): string | null { return this.double; }
}

// The link of each external function that the output uses.
export class FunctionLinks {
    private rows: List<FunctionLink>;
    // By external function: the position of its row plus one.
    private positions: Uint32Vector;

    constructor(rows: owned<List<FunctionLink>>, positions: owned<Uint32Vector>) {
        this.rows = move(rows);
        this.positions = move(positions);
    }

    at(id: ExternalId): FunctionLink {
        const position = this.positions.at(id.position);
        if (position === 0) throw new Error("An external function that was not found before");
        return rowAt(this.rows, position - 1);
    }
}

// Finds the link of each function in `used`. `origins` has the first use of each.
export function selectLinks(program: Program, used: IdList<ExternalKey>, origins: List<Origin>, supplied: SuppliedLinks): FunctionLinks | MojoDiagnostic {
    const repeated = supplied.repeated();
    if (repeated !== null) return new MojoDiagnostic(codeLink, concat("Two links for ", repeated), null);
    let rows = createList<FunctionLink>();
    let positions = zeros(program.rows.externals.count());
    for (let position: uint32 = 0; position < used.count(); position += 1) {
        const id: Id<ExternalKey> = used.at(position);
        const rules = program.rows.externals.at(id).rules.id;
        const link = supplied.find(rules);
        if (link === null) return new MojoDiagnostic(codeLink, concat("No link for ", rules), siteOf(program, rowAt(origins, position)));
        appendRow(rows, link);
        positions.replace(id.position, position + 1);
    }
    return new FunctionLinks(move(rows), move(positions));
}
