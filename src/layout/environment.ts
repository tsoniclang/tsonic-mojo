import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { Body } from "@core/body";
import { ClosureBuild } from "@core/build";
import { CallableConstant } from "@core/constant";
import type { ClosureId, ClosureKey } from "@core/key";
import type { OperationRow } from "@core/operation";
import type { Slot } from "@core/slot";
import { Release, type ReleaseStep } from "@core/release";
import { FunctionEnd, type Verified } from "@core/verified";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { BodyList } from "@program/body-list";
import type { Program } from "@program/program";
import type { Releasing } from "@program/releasing";
import { Stays } from "@program/stays";
import type { TypeId } from "@types/type-rows";

// Where the environment of each closure lies.
export class Environments {
    // By closure: one if its environment is in a block.
    private blocks: Uint32Vector;
    // By type: one for a function type of which some value has an environment in a block.
    private owners: Uint32Vector;

    // Where each closure gets its captures. Only a proved end can use their original suppliers.
    private creators: Uint32Vector;
    private builds: Uint32Vector;
    private direct: Uint32Vector;

    constructor(program: Program, bodies: BodyList) {
        const count = program.rows.closures.count();
        this.creators = zeros(count);
        this.builds = zeros(count);
        this.direct = zeros(count);
        this.blocks = zeros(count);
        this.owners = zeros(program.types.count());
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code: borrow<Verified> = bodies.code(program, body);
            const stays = new Stays(code.body);
            for (let position: uint32 = 0; position < code.body.rows.operations.count(); position += 1) {
                const id = new Id<OperationRow>(position);
                const operation = code.body.rows.operations.at(id).operation;
                // An environment without captures is a constant.
                if (!is<ClosureBuild>(operation)) continue;
                this.creators.replace(operation.body.position, body);
                this.builds.replace(operation.body.position, position);
                if (operation.captures.count === 0 || stays.inside(id)) continue;
                this.blocks.replace(operation.body.position, 1);
                this.owners.replace(code.body.rows.slots.at(operation.result).type.position, 1);
            }
        }
    }

    private ends(this: mut<Environments>, program: Program, bodies: BodyList, releasing: Releasing): void {
        let known = new IdList<ClosureKey>();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code: borrow<Verified> = bodies.code(program, body);
            for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
                const step = code.facts.releases.at(new Id<ReleaseStep>(position));
                if (is<Release>(step) && releasing.throws(step.type)) mark(known, code.end(step.place));
            }
        }
        // A known release can itself end functions in the environment.
        while (known.count() !== 0) {
            const id = known.pop();
            if (this.direct.at(id.position) !== 0) continue;
            this.direct.replace(id.position, 1);
            const body: borrow<Body> = program.rows.closures.at(id).code.body;
            for (let position: uint32 = 0; position < body.captures.count; position += 1) {
                const slot = body.rows.slots.at(body.rows.pool.at<Slot>(body.captures, position));
                if (slot.content.owned() && releasing.throws(slot.type)) mark(known, this.captured(program, bodies, id, position));
            }
        }
    }

    needsEnd(id: ClosureId): boolean { return this.direct.at(id.position) !== 0; }

    captured(program: Program, bodies: BodyList, id: ClosureId, position: uint32): FunctionEnd | null {
        const code: borrow<Verified> = bodies.code(program, this.creators.at(id.position));
        const build = code.body.rows.operations.at(new Id<OperationRow>(this.builds.at(id.position))).operation;
        if (!is<ClosureBuild>(build)) return null;
        const value = code.body.rows.captures.at(code.body.rows.pool.at(build.captures, position)).value;
        if (is<Id<Slot>>(value)) return code.facts.ends.at(value);
        return is<CallableConstant>(program.rows.constants.at(value)) ? new FunctionEnd(null) : null;
    }

    // An environment that contains something with a planned release is in a block too, so that only the release of the function
    // value has to know about it.
    planned(this: mut<Environments>, program: Program, bodies: BodyList, releasing: Releasing): void {
        this.ends(program, bodies, releasing);
        for (let position: uint32 = 0; position < this.blocks.count(); position += 1) {
            const id = new Id<ClosureKey>(position);
            const body: borrow<Body> = program.rows.closures.at(id).code.body;
            for (let capture: uint32 = 0; capture < body.captures.count; capture += 1) {
                const slot = body.rows.slots.at(body.rows.pool.at<Slot>(body.captures, capture));
                if (slot.content.owned() && releasing.has(slot.type)) this.blocks.replace(position, 1);
            }
        }
    }

    block(closure: ClosureId): boolean { return this.blocks.at(closure.position) !== 0; }
    owned(type: TypeId): boolean { return this.owners.at(type.position) !== 0; }
}


function mark(known: mut<IdList<ClosureKey>>, end: FunctionEnd | null): void {
    if (end !== null && end.closure !== null) known.append(end.closure);
}
