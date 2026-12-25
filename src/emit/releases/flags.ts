import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type EdgeWay, wayClosed, wayCompleted, wayFailed } from "@core/bodies/edge";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { ByFlag, Either, type Flag, type FlagChange, type FlagId, type ReleaseStep, type ScopeExit } from "@core/bodies/release";
import type { Run } from "@core/storage/run";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Releases } from "@program/targets/releases";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression, Reference } from "../../tree/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign, Variable } from "../../tree/statement.js";
import { type ExpressionId, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

class FlagEdge implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly way: EdgeWay;
    readonly value: boolean;
    // The flag that keeps this one as it is if it was set before the operation.
    readonly unless: FlagId | null;
    // One more than the next edge of the same operation, or zero.
    readonly next: uint32;

    constructor(flag: FlagId, way: EdgeWay, value: boolean, unless: FlagId | null, next: uint32) {
        this.unless = unless;
        this.flag = flag;
        this.way = way;
        this.value = value;
        this.next = next;
    }
}

// The variables of the flags, and the assignments on their edges.
export class Flags {
    // By flag: its variable, or its field in the frame of a body that waits.
    private names: IdList<Expression>;
    private bindings: IdList<Binding>;
    // Whether a release of this program reads the flag. The others have no variable.
    private used: Uint32Vector;
    // Releases on the exit of a scope inside the scope of their flag. The flag can be read again after them.
    private again: Uint32Vector;
    // For each scope one more than its first flag that is read, and for each flag the next one of its scope. Zero is the end.
    private begins: Uint32Vector;
    private rest: Uint32Vector;
    private edges: List<FlagEdge>;
    // For each operation one more than its first edge, or zero.
    private first: Uint32Vector;
    // What the last operation has to take back.
    private flags: IdList<Flag>;
    private values: IdList<Expression>;

    constructor(source: Source, releases: Releases) {
        this.names = new IdList<Expression>();
        this.bindings = new IdList<Binding>();
        this.edges = createList<FlagEdge>();
        this.first = zeros(source.code.body.rows.operations.count());
        this.flags = new IdList<Flag>();
        this.values = new IdList<Expression>();
        this.used = zeros(source.code.facts.flags.count());
        this.again = zeros(source.code.facts.releases.count());
        this.begins = zeros(source.code.body.rows.scopes.count());
        this.rest = zeros(source.code.facts.flags.count());
        let seen = new PairIndex();
        for (let position: uint32 = 0; position < source.code.facts.exits.count(); position += 1) {
            this.exit(source, releases, seen, source.code.facts.exits.at(new Id<ScopeExit>(position)));
        }
        for (let position: uint32 = 0; position < source.code.facts.releases.count(); position += 1) this.use(source, releases, new Id<ReleaseStep>(position));
        for (let position: uint32 = 0; position < source.code.facts.flags.count(); position += 1) {
            if (this.used.at(position) === 0) continue;
            const id = new Id<Flag>(position);
            const flag = source.code.facts.flags.at(id);
            this.list(source, id, flag.set, true);
            this.list(source, id, flag.clear, false);
        }
        for (let position = source.code.facts.flags.count(); position > 0; position -= 1) {
            if (this.used.at(position - 1) === 0) continue;
            const scope = source.code.facts.flags.at(new Id<Flag>(position - 1)).scope;
            this.rest.replace(position - 1, this.begins.at(scope.position));
            this.begins.replace(scope.position, position);
        }
    }

    // Every list is looked at once for each scope with an exit that has it.
    private exit(this: mut<Flags>, source: Source, releases: Releases, seen: mut<PairIndex>, exit: ScopeExit): void {
        let pending = new Uint32Vector(0xffff_ffff);
        pending.append(releases.of(exit.releases));
        while (pending.count() !== 0) {
            for (let list = pending.pop(); list !== 0 && seen.insert(list, exit.scope.position, 0) === null; list = releases.rest(list)) {
                const id = releases.first(list);
                const step = source.code.facts.releases.at(id);
                if (is<Either>(step)) {
                    pending.append(releases.of(step.first));
                    pending.append(releases.of(step.second));
                    continue;
                }
                const condition = step.when;
                if (is<ByFlag>(condition) && !source.code.facts.flags.at(condition.flag).scope.same(exit.scope)) this.again.replace(id.position, 1);
            }
        }
    }

    readAgain(release: Id<ReleaseStep>): boolean { return this.again.at(release.position) !== 0; }

    // A flag that is read, and those that decide about its changes.
    private mark(this: mut<Flags>, source: Source, id: FlagId): void {
        if (this.used.at(id.position) !== 0) return;
        this.used.replace(id.position, 1);
        const flag = source.code.facts.flags.at(id);
        this.conditions(source, flag.set);
        this.conditions(source, flag.clear);
    }

    // A flag that is named as a condition has no conditions itself.
    private conditions(this: mut<Flags>, source: Source, changes: Run<FlagChange>): void {
        for (let position: uint32 = 0; position < changes.count; position += 1) {
            const unless = source.code.facts.changes.at(source.code.facts.pool.at(changes, position)).unless;
            if (unless !== null) this.used.replace(unless.position, 1);
        }
    }

    private use(this: mut<Flags>, source: Source, releases: Releases, id: Id<ReleaseStep>): void {
        const step = source.code.facts.releases.at(id);
        if (!releases.does(id)) return;
        if (is<Either>(step)) {
            this.mark(source, step.flag);
            return;
        }
        const condition = step.when;
        if (is<ByFlag>(condition)) this.mark(source, condition.flag);
    }

    private list(this: mut<Flags>, source: Source, flag: FlagId, changes: Run<FlagChange>, value: boolean): void {
        for (let position: uint32 = 0; position < changes.count; position += 1) {
            const change = source.code.facts.changes.at(source.code.facts.pool.at(changes, position));
            const edge = change.edge;
            const next = this.first.at(edge.operation.position);
            appendRow(this.edges, new FlagEdge(flag, edge.way, value, change.unless, next));
            this.first.replace(edge.operation.position, rowCount(this.edges));
        }
    }

    // Before anything else is written.
    name(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const binding = frame.link.tree.bindings.add(new Binding("there"));
            this.bindings.append(binding);
            const type = frame.link.plain(intrinsicBool);
            const no = truth(frame.link.tree, false);
            const known = this.used.at(position) === 0 ? null : frame.field("there", type, no);
            const name = known ?? reference(frame.link.tree, binding);
            this.names.append(name);
        }
    }

    // Where the scope begins. In a loop that is once in each round.
    declare(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        for (let next = this.begins.at(scope.position); next !== 0; next = this.rest.at(next - 1)) {
            const flag = source.code.facts.flags.at(new Id<Flag>(next - 1));
            const value = frame.link.tree.expressions.add(new TruthLiteral(flag.start));
            const name = this.names.at(next - 1);
            if (!is<Reference>(frame.link.tree.expressions.at(name))) frame.statement(new Assign(name, value));
            else {
                const type = frame.link.plain(intrinsicBool);
                frame.statement(new Variable(this.bindings.at(next - 1), type, value));
            }
        }
    }

    value(flag: FlagId): ExpressionId { return this.names.at(flag.position); }

    // The assignments for one way out of the operation.
    on(frame: mut<Frame>, operation: OperationId, way: EdgeWay): void {
        this.change(frame, operation, way, true);
        this.change(frame, operation, way, false);
    }

    // The changes with a condition come first, because they need the old value of the other flag.
    private change(frame: mut<Frame>, operation: OperationId, way: EdgeWay, conditional: boolean): void {
        let link = this.first.at(operation.position);
        while (link !== 0) {
            const edge = rowAt(this.edges, link - 1);
            link = edge.next;
            if (edge.way.same(way) && (edge.unless !== null) === conditional) this.set(frame, edge);
        }
    }

    private set(frame: mut<Frame>, edge: FlagEdge): void {
        const target = this.value(edge.flag);
        let value = frame.link.tree.expressions.add(new TruthLiteral(edge.value));
        const unless = edge.unless;
        if (unless !== null) {
            const other = this.value(unless);
            const old = this.value(edge.flag);
            value = frame.link.tree.expressions.add(new Choice(other, old, value));
        }
        frame.statement(new Assign(target, value));
    }

    // Before an operation that can fail or be closed. The old values are kept for `completed`.
    before(this: mut<Flags>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.clear();
        this.values.clear();
        let link = this.first.at(operation.position);
        while (link !== 0) {
            const edge = rowAt(this.edges, link - 1);
            link = edge.next;
            if (!edge.way.same(wayFailed) && !edge.way.same(wayClosed)) continue;
            const binding = frame.link.tree.bindings.add(new Binding(null));
            const old = this.value(edge.flag);
            const type = frame.link.plain(intrinsicBool);
            frame.statement(new Variable(binding, type, old));
            this.flags.append(edge.flag);
            this.values.append(reference(frame.link.tree, binding));
        }
        this.on(frame, operation, wayFailed);
        this.on(frame, operation, wayClosed);
    }

    // Takes back what `before` has set, because the operation has neither failed nor been closed.
    restore(this: mut<Flags>, frame: mut<Frame>): void {
        for (let position = this.flags.count(); position > 0; position -= 1) {
            const target = this.value(this.flags.at(position - 1));
            frame.statement(new Assign(target, this.values.at(position - 1)));
        }
        this.flags.clear();
        this.values.clear();
    }

    completed(this: mut<Flags>, frame: mut<Frame>, operation: OperationId): void {
        this.restore(frame);
        this.on(frame, operation, wayCompleted);
    }
}
