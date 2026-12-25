import type { BodyList } from "@program/body-list";
import type { Program } from "@program/program";
import { SharedOwners } from "@program/shared-owners";
import type { TypeId } from "@types/type-rows";

// Decides how the owners of a `Shared` are counted.
export class Threads {
    private readonly owners: SharedOwners;

    constructor(program: Program, bodies: BodyList) { this.owners = new SharedOwners(program, bodies); }

    // Whether an owner of a block with this payload can reach another thread.
    atomic(payload: TypeId): boolean { return this.owners.cross(payload); }
}
