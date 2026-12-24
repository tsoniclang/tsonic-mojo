import { zeros } from "@base/uint32-vector";
import { move, type uint32 } from "@platform/core";
import { BodyList } from "@program/body-list";
import { Callers, type Reached } from "@program/callers";
import type { Program } from "@program/program";
import { TypeContents } from "@program/type-contents";
import type { TypeId } from "@types/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { Steps } from "./step.js";
import { Suspended } from "./suspended.js";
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
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;
    readonly threads: Threads;
    readonly suspended: Suspended;
    private readonly tasks: Reached;
    private readonly kept: Reached;

    constructor(program: Program) {
        const bodies = new BodyList(program);
        let environments = new Environments(program, bodies);
        const places = placesOf(program);
        this.contents = new TypeContents(program);
        const boxes = new Boxes(places);
        const bits = new Bits(program, places, boxes);
        this.boxes = move(boxes);
        const releasing = new Releasing(program, bodies, this.contents, environments);
        environments.planned(program, releasing.owners);
        this.steps = new Steps(program, releasing);
        this.releasing = move(releasing);
        this.loans = new Loans(program, places);
        this.views = new Views(program);
        this.threads = new Threads(program, bodies);
        this.suspended = new Suspended(program, bodies);
        const callers = new Callers(program, bodies);
        this.tasks = callers.startsTask();
        const constants = bits.kept(program);
        this.bits = move(bits);
        const externals = zeros(program.rows.externals.count());
        this.kept = callers.uses(constants, externals);
        this.environments = move(environments);
        this.bodies = move(bodies);
    }

    // Whether a body has the loop of its thread as an input: it can start a task, calls code that it does not know, or reads a
    // constant that the loop keeps.
    looped(body: uint32): boolean { return this.tasks.body(body) || this.kept.body(body); }
    // The same for a call of a value of this function type, and of a function that an interface asks for.
    valueLooped(type: TypeId): boolean { return this.tasks.value(type) || this.kept.value(type); }
    requirementLooped(type: TypeId, position: uint32): boolean { return this.tasks.requirement(type, position) || this.kept.requirement(type, position); }
    releaseLooped(type: TypeId): boolean { return this.tasks.release(type) || this.kept.release(type); }
}
