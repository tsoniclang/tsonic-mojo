import { Circles } from "@base/circles";
import { Graph } from "@base/graph";
import { Id } from "@base/id";
import type { ClassLayout } from "@core/layout";
import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import { kindArray, kindAtomic, kindMutex, kindRecord, kindUnion } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";

// From each type to the types whose values have a value of it in place, and not in a block.
export function placesOf(program: Program): Graph {
    let graph = new Graph(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const kind = program.types.kind(type);
        if (kind.same(kindArray) || kind.same(kindAtomic) || kind.same(kindMutex)) graph.connect(program.types.argument(type, 0).position, position);
        if (!kind.same(kindUnion) && !kind.same(kindRecord)) continue;
        for (let part: uint32 = 0; part < program.types.partCount(type); part += 1) graph.connect(program.types.part(type, part).position, position);
    }
    for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(position));
        for (let at: uint32 = 0; at < layout.fields.count; at += 1) {
            const field = program.rows.fields.at(program.rows.pool.at(layout.fields, at));
            if (field.content.owned()) graph.connect(field.type.position, layout.type.position);
        }
    }
    return move(graph);
}

// Classes that would contain themselves in place. The field that leads back is a pointer to a block.
export class Boxes {
    private readonly circles: Circles;

    constructor(places: Graph) { this.circles = new Circles(places); }

    // Whether an owned field of this type in this class is in a block of its own.
    at(owner: TypeId, field: TypeId): boolean {
        const group = this.circles.of(owner.position);
        const inner = this.circles.of(field.position);
        return group !== null && inner !== null && group === inner;
    }
}
