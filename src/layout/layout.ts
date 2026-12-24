import { Id } from "@base/id";
import type { Uint32Vector } from "@base/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/key";
import { move, type uint32 } from "@platform/core";
import { BodyList } from "@program/body-list";
import { Callers, type Reached, requirementAt } from "@program/callers";
import type { Program } from "@program/program";
import { TypeContents } from "@program/type-contents";
import type { TypeId } from "@types/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Raising } from "./raising.js";
import { Releasing } from "./release.js";
import { Steps } from "./step.js";
import { Threads } from "./thread.js";
import { Views } from "./view.js";

// How a program is represented in Mojo. It is computed once, before any body is emitted.
export class Layout {
    readonly bodies: BodyList;
    readonly contents: TypeContents;
    readonly boxes: Boxes;
    readonly environments: Environments;
    readonly releasing: Releasing;
    readonly steps: Steps;
    readonly raising: Raising;
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;
    readonly threads: Threads;
    private readonly tasks: Reached;
    private readonly kept: Reached;

    // `externals` has 1 for each external function whose call gives the loop.
    constructor(program: Program, externals: Uint32Vector) {
        const bodies = new BodyList(program);
        let environments = new Environments(program, bodies);
        const places = placesOf(program);
        this.contents = new TypeContents(program);
        const boxes = new Boxes(places);
        const bits = new Bits(program, places, boxes);
        this.boxes = move(boxes);
        const releasing = new Releasing(program, bodies, this.contents, environments);
        environments.planned(program, releasing.owners);
        this.loans = new Loans(program, places);
        this.views = new Views(program);
        this.threads = new Threads(program, bodies);
        const callers = new Callers(program, bodies);
        const tasks = callers.startsTask();
        const constants = bits.kept(program);
        this.bits = move(bits);
        const kept = callers.uses(constants, externals);
        this.steps = new Steps(program, releasing, tasks, kept);
        this.raising = new Raising(program, bodies, releasing);
        this.releasing = move(releasing);
        this.tasks = move(tasks);
        this.kept = move(kept);
        this.environments = move(environments);
        this.bodies = move(bodies);
    }

    // What a call of the body gives.
    result(program: Program, body: uint32): TypeId {
        const first = this.bodies.instances;
        if (body < first) return program.rows.instances.at(new Id<InstanceKey>(body)).signature.result;
        return program.rows.closures.at(new Id<ClosureKey>(body - first)).signature.result;
    }

    // Whether a body has the loop of its thread as an input: it can start a task, calls code that it does not know, or reads a
    // constant that the loop keeps.
    looped(body: uint32): boolean { return this.tasks.body(body) || this.kept.body(body); }
    // The same for a call of a value of this function type, and of a function that an interface asks for.
    valueLooped(type: TypeId): boolean { return this.tasks.value(type) || this.kept.value(type); }
    requirementLooped(program: Program, type: TypeId, position: uint32): boolean {
        const id = requirementAt(program, type, position);
        return this.tasks.requirement(id) || this.kept.requirement(id);
    }
    releaseLooped(type: TypeId): boolean { return this.tasks.release(type) || this.kept.release(type); }
}
