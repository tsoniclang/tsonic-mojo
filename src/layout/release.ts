import { Id } from "@base/id";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { ClassLayout } from "@core/layout";
import { move, type uint32 } from "@platform/core";
import type { BodyList } from "@program/body-list";
import type { Program } from "@program/program";
import { Releasing as Owners } from "@program/releasing";
import type { TypeContents } from "@program/type-contents";
import { kindGuard, kindInterface, produces } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";
import type { Environments } from "./environment.js";

// A type of a Mojo library. Its destructor is right, and the plan says when it runs.
export function foreign(program: Program, type: TypeId): boolean {
    const layout = program.rows.classLayout(type);
    return layout !== null && layout.form.external !== null;
}

// The types whose release is work of this platform, without a hook.
function countedTypes(program: Program, environments: Environments): Uint32Vector {
    let own = zeros(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const kind = program.types.kind(type);
        if (kind.same(kindGuard) || kind.same(kindInterface) || produces(kind) || environments.owned(type)) own.replace(position, 1);
    }
    for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(position));
        if (layout.form.external !== null) own.replace(layout.type.position, 1);
    }
    return move(own);
}

// Which types have a planned release. Mojo releases all others by itself.
export class Releasing {
    // What the choice of the releases in the shared compiler asks.
    readonly owners: Owners;

    constructor(program: Program, bodies: BodyList, contents: TypeContents, environments: Environments) {
        let own = countedTypes(program, environments);
        // Types that can own themselves are planned too, because the destructors of Mojo would call each other, and so is what owns them.
        const first = new Owners(program, bodies, own);
        let deep = zeros(program.types.count());
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            if (first.group(new Id<TypeRow>(position)) !== null) deep.replace(position, 1);
        }
        contents.owned().spread(deep);
        for (let position: uint32 = 0; position < deep.count(); position += 1) if (deep.at(position) !== 0) own.replace(position, 1);
        this.owners = new Owners(program, bodies, own);
    }

    has(type: TypeId): boolean { return this.owners.has(type); }
    // Whether it can end with an error. Then what follows it has to be protected.
    throws(type: TypeId): boolean { return this.owners.throws(type); }
    // Whether the hook of the type can, without what the parts do.
    hookThrows(type: TypeId): boolean { return this.owners.hookThrows(type); }
    // The types that can own each other at any depth have one number. Null for all others.
    group(type: TypeId): uint32 | null { return this.owners.group(type); }
}
