import { Id } from "@base/id";
import { Uint32Vector, zeros } from "@base/uint32-vector";
import type { BodyRows } from "@core/body";
import { BreakExit, ContinueExit, Leave, Loop } from "@core/control";
import type { LoopId } from "@core/marks";
import type { OperationId, OperationRow } from "@core/operation";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Outline } from "@program/outline";
import type { Source } from "./source.js";

// A way out of a loop that ends another loop around it, or goes on with that one.
export class Crossing implements ImplicitlyCopyable {
    readonly target: LoopId;
    readonly next: boolean;

    constructor(target: LoopId, next: boolean) {
        this.target = target;
        this.next = next;
    }

    same(other: Crossing): boolean { return this.target.same(other.target) && this.next === other.next; }
}

// Where an operation goes that leaves a loop, or null.
export function crossingOf(row: Leave): Crossing | null {
    const exit = row.exit;
    if (is<BreakExit>(exit)) return new Crossing(exit.loop, false);
    return is<ContinueExit>(exit) ? new Crossing(exit.loop, true) : null;
}

// For each loop the ways that pass it. After the loop, a flag tells them from each other and from the end of the loop.
export class Crossings {
    private rows: List<Crossing>;
    // By row: one more than the next row of the same loop, or zero. By loop: the same for its last row.
    private rest: Uint32Vector;
    private lasts: Uint32Vector;
    // One if the loop can end in its own way.
    private ends: Uint32Vector;
    // One for each operation whose way needs a flag.
    private flags: Uint32Vector;
    // Whether any of them does.
    flagged: boolean;

    constructor(source: Source, outline: Outline) {
        const rows: borrow<BodyRows> = source.code.body.rows;
        this.rows = createList<Crossing>();
        this.rest = new Uint32Vector(0xffff_ffff);
        this.lasts = zeros(rows.loops.count());
        this.ends = zeros(rows.loops.count());
        this.flags = zeros(rows.operations.count());
        this.flagged = false;
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            const operation = rows.operations.at(id).operation;
            if (is<Loop>(operation) && source.completes(id)) this.ends.replace(operation.mark.position, 1);
            const crossing = is<Leave>(operation) ? crossingOf(operation) : null;
            if (crossing !== null) this.walk(rows, outline, id, crossing, false);
        }
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            const crossing = is<Leave>(operation) ? crossingOf(operation) : null;
            if (crossing !== null) this.walk(rows, outline, new Id<OperationRow>(position), crossing, true);
        }
    }

    // Goes through the loops between the operation and its target. The first time it collects them, the second time it asks
    // whether one of them needs the flag.
    private walk(this: mut<Crossings>, rows: BodyRows, outline: Outline, id: OperationId, crossing: Crossing, ask: boolean): void {
        let block = outline.spot(id).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const around = rows.operations.at(owner).operation;
            if (is<Loop>(around)) {
                if (around.mark.same(crossing.target)) return;
                if (!ask) this.add(around.mark, crossing);
                else if (this.tested(around.mark, crossing)) {
                    this.flags.replace(id.position, 1);
                    this.flagged = true;
                }
            }
            block = outline.spot(owner).block;
        }
    }

    private add(this: mut<Crossings>, loop: LoopId, crossing: Crossing): void {
        for (let row = this.first(loop); row !== 0; row = this.after(row)) if (this.at(row).same(crossing)) return;
        appendRow(this.rows, crossing);
        this.rest.append(this.lasts.at(loop.position));
        this.lasts.replace(loop.position, rowCount(this.rows));
    }

    // The ways that pass a loop: `for (let row = first(loop); row !== 0; row = after(row))`.
    first(loop: LoopId): uint32 { return this.lasts.at(loop.position); }
    after(row: uint32): uint32 { return this.rest.at(row - 1); }
    at(row: uint32): Crossing { return rowAt(this.rows, row - 1); }

    // Whether a flag is asked after the loop. If the loop has no end of its own, the first of its ways needs no question.
    tested(loop: LoopId, crossing: Crossing): boolean {
        return this.ends.at(loop.position) !== 0 || !this.at(this.first(loop)).same(crossing);
    }

    // Whether the operation has to set the flag of its way.
    sets(id: OperationId): boolean { return this.flags.at(id.position) !== 0; }
}
