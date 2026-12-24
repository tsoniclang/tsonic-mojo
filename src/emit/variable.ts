import { Id } from "@base/id";
import type { IdList } from "@base/id-list";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { BodyRows } from "@core/body";
import { Begin, Complete } from "@core/build";
import { type Exit, Leave, Protect, ReturnExit } from "@core/control";
import { Inputs, partSlots, resultOf, returnedTo } from "@core/inputs";
import type { OperationId, OperationRow } from "@core/operation";
import { Parts } from "@core/parts";
import { ElementStep, type PlaceId } from "@core/place";
import { type Continuation, Either, type ScopeExit } from "@core/release";
import { InputSlot, isResult, type Slot, type SlotId, SlotUse } from "@core/slot";
import { Write } from "@core/transfer";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { type Outline, Spot } from "@program/outline";
import type { Releases } from "@program/releases";
import type { Levels } from "./level.js";
import type { Literals } from "./literal.js";
import { Mentions } from "./mention.js";
import type { Source } from "./source.js";

// Finds for every slot whether it has a variable, and where that is declared: in the innermost block that contains every
// use, before the first of them.
export class Variables {
    // One more than the block, or zero, and the position there.
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // One more than the first operation that writes, or zero, and whether the slot is declared there.
    private writers: Uint32Vector;
    private starts: Uint32Vector;
    private reads: Uint32Vector;
    // One for a result slot of which every write is followed by the return.
    private direct: Uint32Vector;
    // One for the error of a handler, which the `except` declares.
    private caught: Uint32Vector;
    // Where each slot is used.
    mentions: Mentions;
    // Whether the operation does its part of a use after its point.
    private behind: boolean;

    constructor(source: Source, outline: Outline, levels: Levels, releases: Releases, literals: Literals) {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const count = rows.slots.count();
        this.blocks = zeros(count);
        this.positions = zeros(count);
        this.writers = zeros(count);
        this.starts = zeros(count);
        this.reads = zeros(count);
        this.direct = zeros(count);
        this.caught = zeros(count);
        this.mentions = new Mentions();
        this.behind = false;
        this.operations(source, outline, levels, literals);
        for (let position: uint32 = 0; position < source.code.facts.exits.count(); position += 1) this.exit(source, levels, releases, new Id<ScopeExit>(position));
        for (let position: uint32 = 0; position < count; position += 1) if (this.first(source, levels, position)) this.starts.replace(position, 1);
        this.results(source, outline);
    }

    private operations(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, literals: Literals): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        let inputs = new Inputs();
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            const operation = rows.operations.at(id).operation;
            const spot = levels.operation(id);
            const part = literals.has(id);
            // An object that is written as one call is there with its `Complete`.
            if (is<Complete>(operation) && part) {
                this.write(levels, operation.object, id);
                continue;
            }
            if (is<Begin>(operation) && part) continue;
            inputs.read(rows, operation);
            this.behind = false;
            const object = part && is<Write>(operation) ? source.place(operation.place).root : null;
            for (let input: uint32 = 0; input < inputs.count(); input += 1) {
                const slot = inputs.at(input).slot;
                if (object === null || !is<Id<Slot>>(object) || !object.same(slot)) this.use(source, levels, slot, spot);
            }
            this.behind = true;
            const handler = is<Protect>(operation) ? operation.handler : null;
            if (handler !== null) this.caught.replace(handler.error.position, 1);
            const result = resultOf(operation);
            if (result !== null) this.write(levels, result, id);
            const back = returnedTo(operation);
            if (back !== null) this.mention(levels, back, spot);
            if (is<Leave>(operation)) this.through(source, outline, levels, id, operation.exit);
            if (is<Parts>(operation)) this.fill(levels, partSlots(rows, operation), id);
            if (!is<Write>(operation)) continue;
            const place = source.place(operation.place);
            const root = place.root;
            if (is<Id<Slot>>(root) && place.steps.count === 0) this.write(levels, root, id);
        }
    }

    // A result that passes a finalizer is there behind it.
    private through(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, id: OperationId, exit: Exit): void {
        const value = is<ReturnExit>(exit) ? exit.value : null;
        if (value === null) return;
        let block = outline.spot(id).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const around = source.code.body.rows.operations.at(owner).operation;
            if (is<Protect>(around) && around.finalizer !== null && !outline.last(block)) this.mention(levels, value, levels.operation(owner));
            block = outline.spot(owner).block;
        }
    }

    private fill(this: mut<Variables>, levels: Levels, slots: IdList<Slot>, id: OperationId): void {
        for (let position: uint32 = 0; position < slots.count(); position += 1) this.write(levels, slots.at(position), id);
    }

    // The releases on a way out use their owners after the operation.
    private exit(this: mut<Variables>, source: Source, levels: Levels, releases: Releases, id: Id<ScopeExit>): void {
        const exit = source.code.facts.exits.at(id);
        const spot = levels.operation(exit.edge.operation);
        this.behind = true;
        this.list(source, levels, releases, releases.of(exit.releases), spot);
        this.list(source, levels, releases, releases.of(source.code.facts.operations.at(exit.edge.operation).previous), spot);
    }

    private list(this: mut<Variables>, source: Source, levels: Levels, releases: Releases, first: uint32, spot: Spot): void {
        for (let list = first; list !== 0; list = releases.rest(list)) {
            const step = source.code.facts.releases.at(releases.first(list));
            if (is<Either>(step)) {
                this.list(source, levels, releases, releases.of(step.first), spot);
                this.list(source, levels, releases, releases.of(step.second), spot);
            } else this.place(source, levels, step.place, spot);
        }
    }

    private mention(this: mut<Variables>, levels: Levels, slot: SlotId, spot: Spot): void {
        this.mentions.add(slot, spot, this.behind);
        const block = this.blocks.at(slot.position);
        const joined = block === 0 ? spot : levels.join(new Spot(block - 1, this.positions.at(slot.position)), spot);
        this.blocks.replace(slot.position, joined.block + 1);
        this.positions.replace(slot.position, joined.position);
    }

    // A loan that only names a place uses what is in that place.
    private use(this: mut<Variables>, source: Source, levels: Levels, slot: SlotId, spot: Spot): void {
        this.reads.replace(slot.position, 1);
        this.mention(levels, slot, spot);
        const named = source.named(slot);
        if (named !== null) this.place(source, levels, named, spot);
    }

    private place(this: mut<Variables>, source: Source, levels: Levels, id: PlaceId, spot: Spot): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const place = rows.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) this.use(source, levels, root, spot);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = rows.steps.at(rows.pool.at(place.steps, position));
            if (!is<ElementStep>(step)) continue;
            const index = step.index;
            if (is<Id<Slot>>(index)) this.use(source, levels, index, spot);
        }
    }

    private write(this: mut<Variables>, levels: Levels, slot: SlotId, id: OperationId): void {
        const spot = levels.operation(id);
        const first = this.writers.at(slot.position);
        if (first === 0 || spot.position < levels.operation(new Id<OperationRow>(first - 1)).position) {
            this.writers.replace(slot.position, id.position + 1);
        }
        this.mention(levels, slot, spot);
    }

    // Whether the first operation that writes the slot is where the slot is declared.
    private first(source: Source, levels: Levels, slot: uint32): boolean {
        if (this.writers.at(slot) === 0) return false;
        const id = new Id<OperationRow>(this.writers.at(slot) - 1);
        if (source.code.facts.operations.at(id).previous !== null) return false;
        const written = levels.operation(id);
        return written.block + 1 === this.blocks.at(slot) && written.position === this.positions.at(slot);
    }

    private results(this: mut<Variables>, source: Source, outline: Outline): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const late = delayed(source, outline);
        for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
            if (!isResult(rows.slots.at(new Id<Slot>(position)))) continue;
            if (this.reads.at(position) === 0 && late.at(position) === 0) this.direct.replace(position, 1);
            // The return reads it.
            this.reads.replace(position, 1);
        }
    }

    // Whether something uses the value after it was written.
    read(slot: SlotId): boolean { return this.reads.at(slot.position) !== 0; }

    // Whether the value is written in the `return`.
    returned(slot: SlotId): boolean { return this.direct.at(slot.position) !== 0; }

    // Whether the slot has a variable of its own. An input has the one of the function.
    declared(source: Source, slot: SlotId): boolean {
        return this.caught.at(slot.position) === 0 && !source.nested(slot) && this.held(source, slot);
    }

    // Whether something has to hold the value, also of a temporary.
    private held(source: Source, slot: SlotId): boolean {
        if (!is<SlotUse>(source.slot(slot).role) || this.returned(slot) || !this.read(slot)) return false;
        return source.named(slot) === null && !source.pin(slot);
    }

    // Whether the slot can be a field of a frame.
    lasting(source: Source, slot: SlotId): boolean {
        if (is<InputSlot>(source.slot(slot).role)) return true;
        return this.held(source, slot) && (this.caught.at(slot.position) !== 0 || this.at(slot) !== null);
    }

    // Whether the variable is declared together with its first value.
    begins(slot: SlotId): boolean { return this.starts.at(slot.position) !== 0; }
    // Whether this operation gives it that value.
    beginsAt(slot: SlotId, id: OperationId): boolean { return this.begins(slot) && this.writers.at(slot.position) === id.position + 1; }

    // Null for a slot that no operation mentions.
    at(slot: SlotId): Spot | null {
        const block = this.blocks.at(slot.position);
        return block === 0 ? null : new Spot(block - 1, this.positions.at(slot.position));
    }
}

// The slots with a write that is not followed by the return of this slot, or with a finalizer in between.
function delayed(source: Source, outline: Outline): Uint32Vector {
    const rows: borrow<BodyRows> = source.code.body.rows;
    let result = zeros(rows.slots.count());
    for (let position: uint32 = 0; position < source.code.facts.continuations.count(); position += 1) {
        const value = source.code.facts.continuations.at(new Id<Continuation>(position)).value;
        if (value !== null) result.replace(value.position, 1);
    }
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const id = new Id<OperationRow>(position);
        const operation = rows.operations.at(id).operation;
        const other = resultOf(operation);
        if (other !== null) result.replace(other.position, 1);
        if (is<Parts>(operation)) {
            const parts = partSlots(rows, operation);
            for (let part: uint32 = 0; part < parts.count(); part += 1) result.replace(parts.at(part).position, 1);
        }
        if (!is<Write>(operation)) continue;
        const place = rows.places.at(operation.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) continue;
        const next = outline.following(rows, id);
        const given = next === null ? null : returnedSlot(rows, next);
        if (place.steps.count !== 0 || given === null || !given.same(root)) result.replace(root.position, 1);
    }
    return move(result);
}

function returnedSlot(rows: BodyRows, id: OperationId): SlotId | null {
    const operation = rows.operations.at(id).operation;
    if (!is<Leave>(operation)) return null;
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}
