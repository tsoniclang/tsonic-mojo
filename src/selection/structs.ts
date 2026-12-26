import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import type { Place } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import type { ModuleId } from "@source/project";
import { kindCallable, kindRecord, kindSequence, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { dispatched } from "../layout/union.js";
import { concat, decimal } from "../platform/format.js";
import type { TakenNames } from "./taken.js";

// The module with the structs of records and unions, which belong to no module of the program.
export const typesModule = "tsonic_types";

// The struct of a type of the program: a class, a record, a union, a function type, an interface or a sequence.
export class StructName implements ImplicitlyCopyable {
    readonly type: TypeId;
    // Null for a record, a union, a function type and a sequence.
    readonly module: ModuleId | null;
    readonly name: string;

    constructor(type: TypeId, module: ModuleId | null, name: string) {
        this.type = type;
        this.module = module;
        this.name = name;
    }
}

// From each closed type to the types that its form in Mojo names.
function partsOf(program: Program): Graph {
    let graph = new Graph(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const kind = program.types.kind(type);
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let part: uint32 = 0; part < program.types.partCount(type); part += 1) graph.connect(position, program.types.part(type, part).position);
        } else if (kind.same(kindCallable)) {
            graph.connect(position, program.types.resultType(type).position);
            for (let input: uint32 = 0; input < program.types.parameterCount(type); input += 1) {
                graph.connect(position, program.types.parameterType(type, input).position);
            }
        } else if (program.types.applied(type)) {
            for (let input: uint32 = 0; input < program.types.argumentCount(type); input += 1) graph.connect(position, program.types.argument(type, input).position);
        }
        const fields = program.rows.fieldsOf(type);
        if (fields === null) continue;
        for (let at: uint32 = 0; at < fields.count; at += 1) graph.connect(position, program.rows.fields.at(program.rows.pool.at(fields, at)).type.position);
    }
    return move(graph);
}

// By type: one if a function, a constant or another such type of the output names it.
function usedTypes(program: Program, reach: Reach, layout: Layout): Uint32Vector {
    let used = zeros(program.types.count());
    for (let position: uint32 = 0; position < reach.bodies.count(); position += 1) {
        const code: borrow<Verified> = layout.bodies.code(program, reach.bodies.at(position));
        // No slot has the result of a generator, and only a caller has the one of a function that never returns.
        used.replace(layout.result(program, reach.bodies.at(position)).position, 1);
        for (let slot: uint32 = 0; slot < code.body.rows.slots.count(); slot += 1) used.replace(code.body.rows.slots.at(new Id<Slot>(slot)).type.position, 1);
        for (let place: uint32 = 0; place < code.body.rows.places.count(); place += 1) used.replace(code.body.rows.places.at(new Id<Place>(place)).type.position, 1);
    }
    for (let position: uint32 = 0; position < reach.constants.count(); position += 1) {
        if (reach.constants.at(position) !== 0) used.replace(program.rows.moduleConstants.at(new Id<ModuleConstantKey>(position)).type.position, 1);
    }
    // The function that is called can be a constant.
    for (let position: uint32 = 0; position < program.rows.constants.count(); position += 1) {
        const constant = program.rows.constants.at(new Id<Constant>(position));
        const target = is<CallableConstant>(constant) ? constant.target : null;
        if (is<CallableConstant>(constant) && (!is<Id<InstanceKey>>(target) || reach.instances.at(target.position) !== 0)) used.replace(constant.type.position, 1);
    }
    partsOf(program).spread(used);
    return move(used);
}

function declared(program: Program, type: TypeId): Origin | null {
    const layout = program.rows.classLayout(type);
    if (layout !== null) return layout.origin;
    const seen = program.rows.interfaceLayout(type);
    return seen === null ? null : seen.origin;
}

function wanted(program: Program, type: TypeId): string {
    const seen = program.rows.interfaceLayout(type);
    return seen === null ? program.rows.className(type) : seen.name;
}

// The types that the output has a struct for, in the order of the program.
export class OutputStructs {
    private rows: List<StructName>;
    // By type: one more than its row, or zero.
    private positions: Uint32Vector;
    // By type: one if the output names it.
    private used: Uint32Vector;

    constructor(program: Program, reach: Reach, layout: Layout, names: mut<TakenNames>) {
        this.rows = createList<StructName>();
        this.positions = zeros(program.types.count());
        this.used = usedTypes(program, reach, layout);
        let records: uint32 = 0;
        let unions: uint32 = 0;
        let callables: uint32 = 0;
        let sequences: uint32 = 0;
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (this.used.at(position) === 0 || program.types.open(type)) continue;
            const kind = program.types.kind(type);
            const sequence = kind.same(kindSequence);
            if (!sequence && !dispatched(kind) && !ownStruct(program, type)) continue;
            const origin = declared(program, type);
            if (origin !== null) {
                const module = program.site(origin).module;
                const name = names.free(module.position, wanted(program, type));
                this.add(new StructName(type, module, name));
            } else if (kind.same(kindCallable)) {
                callables += 1;
                this.add(new StructName(type, null, concat("Function_", decimal(callables))));
            } else if (sequence) {
                sequences += 1;
                this.add(new StructName(type, null, concat("Sequence_", decimal(sequences))));
            } else if (kind.same(kindRecord)) {
                records += 1;
                this.add(new StructName(type, null, concat("Record_", decimal(records))));
            } else {
                unions += 1;
                this.add(new StructName(type, null, concat("Union_", decimal(unions))));
            }
        }
    }

    uses(type: TypeId): boolean { return this.used.at(type.position) !== 0; }

    private add(this: mut<OutputStructs>, row: StructName): void {
        appendRow(this.rows, row);
        this.positions.replace(row.type.position, rowCount(this.rows));
    }

    // Whether there is one that belongs to no module.
    common(): boolean {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) if (this.row(position).module === null) return true;
        return false;
    }

    count(): uint32 { return rowCount(this.rows); }
    row(position: uint32): borrow<StructName, this> { return rowAt(this.rows, position); }

    at(type: TypeId): borrow<StructName, this> {
        const position = this.positions.at(type.position);
        if (position === 0) throw new Error("A type without a struct in the output");
        return this.row(position - 1);
    }
}
