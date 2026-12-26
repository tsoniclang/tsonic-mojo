import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import type { OperationId } from "@core/operations/operation";
import { Error, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";

// The current host specialization and the names of one device variant in this module.
export class KernelOutput {
    hosts: Uint32Vector;
    host: uint32 | null;
    launch: uint32 | null;
    device: uint32 | null;
    provider: string;
    position: Id<Expression> | null;
    routines: PairIndex;
    forms: PairIndex;
    fixed: PairIndex;
    submissions: PairIndex;
    answers: Uint32Vector;
    places: PairIndex;
    bounds: PairIndex;
    origins: List<Origin>;
    messages: List<string>;
    private roots: PairIndex;

    constructor(program: Program) {
        this.hosts = zeros(rowCount(program.kernels.hosts));
        this.host = null;
        this.launch = null;
        this.device = null;
        this.position = null;
        this.provider = "";
        this.routines = new PairIndex();
        this.forms = new PairIndex();
        this.fixed = new PairIndex();
        this.submissions = new PairIndex();
        this.places = new PairIndex();
        this.bounds = new PairIndex();
        this.origins = createList<Origin>();
        this.messages = createList<string>();
        this.answers = zeros(0);
        this.roots = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(program.kernels.hosts); i += 1) {
            const row = rowAt(program.kernels.hosts, i);
            if (row.bindings === 0) this.roots.insert(row.body, 0, i);
        }
    }

    variant(this: mut<KernelOutput>): void {
        this.routines = new PairIndex();
        this.bounds = new PairIndex();
        this.places = new PairIndex();
        this.origins = createList<Origin>();
        this.messages = createList<string>();
    }

    selected(program: Program, body: uint32, id: OperationId): uint32 | null {
        const host = this.host ?? this.roots.lookup(body, 0);
        if (host === null) return null;
        return rowAt(program.kernels.hosts, host).calls.lookup(id.position, 0);
    }

    submission(program: Program, body: uint32, id: OperationId, input: uint32): uint32 | null {
        const host = this.host ?? this.roots.lookup(body, 0);
        if (host === null) return null;
        for (let i: uint32 = 0; i < rowCount(program.kernels.launches); i += 1) {
            const launch = rowAt(program.kernels.launches, i);
            if (launch.host === host && launch.operation.same(id) && launch.input === input) return i;
        }
        return null;
    }

    routine(index: uint32): Id<Binding> {
        const found = this.routines.lookup(index, 0);
        if (found === null) throw new Error("A device call without its selected routine");
        return new Id<Binding>(found);
    }

    at(): Id<Expression> {
        if (this.position === null) throw new Error("A device call without its position");
        return this.position;
    }

    answer(program: Program, feature: string): boolean {
        if (this.launch === null) throw new Error("A device test without a launch");
        const launch = rowAt(program.kernels.launches, this.launch);
        for (let i: uint32 = 0; i < rowCount(launch.plan.queries); i += 1) {
            if (rowAt(launch.plan.queries, i) === feature) return this.answers.at(i) !== 0;
        }
        throw new Error("A device test that the program did not request");
    }
}
