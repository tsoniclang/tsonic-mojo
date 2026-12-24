import { Graph } from "@base/graph";
import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { BodyRows } from "@core/body";
import { Call } from "@core/call";
import { Protect } from "@core/control";
import type { InstanceKey } from "@core/key";
import type { OperationId, OperationRow } from "@core/operation";
import type { ScopeExit } from "@core/release";
import type { Verified } from "@core/verified";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { BodyList } from "@program/body-list";
import { Exits } from "@program/exits";
import { Outline } from "@program/outline";
import type { Program } from "@program/program";
import { Releases } from "@program/releases";
import type { TypeRow } from "@types/type-rows";
import type { Releasing } from "./release.js";

// Which operations and bodies can end with an error with the closed types of the program, also of a release. The facts of a body
// belong to all its instances, and for a type parameter they do not know whether a release can fail.
export class Raising {
    // By body: the number of its first operation in `marks`.
    private bases: Uint32Vector;
    private marks: Uint32Vector;
    // One for a body from which an error can come out.
    private bodies: Uint32Vector;

    constructor(program: Program, list: BodyList, releasing: Releasing) {
        this.bases = zeros(list.count);
        this.bodies = zeros(list.count);
        let total: uint32 = 0;
        for (let body: uint32 = 0; body < list.count; body += 1) {
            this.bases.replace(body, total);
            total += list.code(program, body).body.rows.operations.count();
        }
        this.marks = zeros(total);
        let some = false;
        for (let position: uint32 = 0; position < program.types.count(); position += 1) if (releasing.throws(new Id<TypeRow>(position))) some = true;
        let callers = new Graph(list.count);
        for (let body: uint32 = 0; body < list.count; body += 1) {
            const code = list.code(program, body);
            const outline = new Outline(code.body);
            if (code.facts.fails) this.bodies.replace(body, 1);
            for (let position: uint32 = 0; position < code.body.rows.operations.count(); position += 1) {
                const id = new Id<OperationRow>(position);
                if (code.facts.operations.at(id).fails) this.marks.replace(this.bases.at(body) + position, 1);
                const callee = instanceOf(code.body.rows, id);
                // The error of a body that waits comes with its result.
                if (callee === null || list.form(program, callee).waits || list.form(program, callee).yields) continue;
                if (!caught(code.body.rows, outline, id)) callers.connect(callee, body);
            }
            if (some) this.releases(program, releasing, code, outline, body);
        }
        callers.spread(this.bodies);
        for (let body: uint32 = 0; body < list.count; body += 1) this.calls(list.code(program, body), body);
    }

    private raise(this: mut<Raising>, rows: BodyRows, outline: Outline, body: uint32, id: OperationId): void {
        const place = this.bases.at(body) + id.position;
        this.marks.replace(place, 1);
        if (!caught(rows, outline, id)) this.bodies.replace(body, 1);
    }

    // The error of a release at the end of a scope comes out of this scope.
    private releases(this: mut<Raising>, program: Program, releasing: Releasing, code: Verified, outline: Outline, body: uint32): void {
        const rows: borrow<BodyRows> = code.body.rows;
        const lists = new Releases(code, releasing.owners, zeros(code.facts.releases.count()));
        const exits = new Exits(code, program.types, releasing.owners, lists, outline);
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            if (exits.replacedThrows(id) || exits.shortensThrows(id)) this.raise(rows, outline, body, id);
        }
        for (let position: uint32 = 0; position < code.facts.exits.count(); position += 1) {
            const exit = code.facts.exits.at(new Id<ScopeExit>(position));
            if (!lists.throws(lists.of(exit.releases))) continue;
            const owner = outline.owner(outline.scope(exit.scope));
            if (owner === 0) this.bodies.replace(body, 1);
            else this.raise(rows, outline, body, new Id<OperationRow>(owner - 1));
        }
    }

    private calls(this: mut<Raising>, code: Verified, body: uint32): void {
        for (let position: uint32 = 0; position < code.body.rows.operations.count(); position += 1) {
            const callee = instanceOf(code.body.rows, new Id<OperationRow>(position));
            const place = this.bases.at(body) + position;
            if (callee !== null && this.bodies.at(callee) !== 0) this.marks.replace(place, 1);
        }
    }

    // Whether an error can come out of a call of the body.
    body(body: uint32): boolean { return this.bodies.at(body) !== 0; }
    // Whether one can come out of the operation. For a scope it is only one of its own releases.
    operation(body: uint32, id: OperationId): boolean { return this.marks.at(this.bases.at(body) + id.position) !== 0; }
}

// The number of the body that a call names, or null.
function instanceOf(rows: BodyRows, id: OperationId): uint32 | null {
    const operation = rows.operations.at(id).operation;
    if (!is<Call>(operation)) return null;
    const target = operation.target;
    return is<Id<InstanceKey>>(target) ? target.position : null;
}

// Whether a handler of the body gets the error of the operation.
function caught(rows: BodyRows, outline: Outline, id: OperationId): boolean {
    let block = outline.spot(id).block;
    while (block !== 0) {
        const owner = outline.owner(block);
        const around = rows.operations.at(new Id<OperationRow>(owner - 1)).operation;
        // The body is the first block of a `try`.
        if (is<Protect>(around) && around.handler !== null && outline.owner(block - 1) !== owner) return true;
        block = outline.spot(new Id<OperationRow>(owner - 1)).block;
    }
    return false;
}
