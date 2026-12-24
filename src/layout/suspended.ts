import type { OperationId } from "@core/operation";
import type { uint32 } from "@platform/core";
import type { BodyList } from "@program/body-list";
import { Frames } from "@program/frames";
import type { Program } from "@program/program";

// Where the frame of each task and sequence lies.
export class Suspended {
    private readonly frames: Frames;

    constructor(program: Program, bodies: BodyList) { this.frames = new Frames(program, bodies); }

    // Whether the frame of what this call makes lies in the frame or the variables of the body with the call.
    inside(body: uint32, call: OperationId): boolean { return this.frames.inside(body, call); }
}
