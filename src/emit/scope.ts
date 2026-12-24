import type { IdList } from "@base/id-list";
import { Uint32Vector } from "@base/uint32-vector";
import { type EdgeWay, wayCompleted, wayFailed, wayLeft, wayReleased } from "@core/edge";
import type { ScopeId } from "@core/marks";
import type { OperationId } from "@core/operation";
import type { ScopeExit } from "@core/release";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { type ExitId, failure } from "@program/exits";
import type { Statement } from "../tree/statement.js";
import { Flags } from "./flags.js";
import type { Frame } from "./frame.js";
import { Attempts, guard, Signatures } from "./handler.js";
import type { Plan } from "./plan.js";
import { Lists, releaseList, releaseLists } from "./release.js";
import type { Source } from "./source.js";

function include(frame: mut<Frame>, statements: IdList<Statement>): void {
    for (let position: uint32 = 0; position < statements.count(); position += 1) frame.include(statements.at(position));
}

// Writes what each scope releases on each way out of it. Every way has its own list in the text, because Mojo checks for each of
// them that every owner is released once.
export class Scopes {
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    flags: Flags;
    private signatures: Signatures;
    private attempts: Attempts;

    constructor(source: Source, plan: Plan) {
        this.source = source;
        this.plan = plan;
        this.flags = new Flags(source, plan.releases);
        this.signatures = new Signatures();
        this.attempts = new Attempts();
    }

    private exit(id: ExitId): ScopeExit { return this.source.code.facts.exits.at(id); }

    // What is released on this way out of the operation, in all scopes except one.
    private signature(this: mut<Scopes>, operation: OperationId, way: EdgeWay, except: ScopeId | null): uint32 {
        let lists = new Uint32Vector(0xffff_ffff);
        let next = this.plan.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!exit.edge.way.same(way) || !this.plan.exits.matters(id)) continue;
            if (except === null || !exit.scope.same(except)) lists.append(this.plan.releases.of(exit.releases));
        }
        let result: uint32 = 0;
        for (let position = lists.count(); position > 0; position -= 1) result = this.signatures.before(lists.at(position - 1), result);
        return result;
    }

    // What follows belongs to the `try` with this signature.
    private inside(this: mut<Scopes>, frame: mut<Frame>, signature: uint32): void {
        if (signature === this.attempts.signature) return;
        this.close(frame);
        if (signature !== 0) this.attempts.begin(frame, signature);
    }

    // The end of the statements that share a `try`.
    close(this: mut<Scopes>, frame: mut<Frame>): void {
        if (this.attempts.signature === 0) return;
        frame.flush();
        const lists = this.signatures.all(this.attempts.signature);
        let releases = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), lists);
        this.attempts.end(frame, releases);
    }

    // Before an operation that is no block. One that cannot fail stands wherever it is.
    before(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.before(frame, operation);
        const shortens = this.plan.exits.shortensThrows(operation);
        if (!this.source.code.facts.operations.at(operation).fails && !shortens) return;
        const signature = this.signature(operation, shortens ? wayReleased : wayFailed, null);
        this.inside(frame, signature);
    }

    // The release of the previous value of a `Write`, which comes before the store.
    previous(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): IdList<Statement> {
        if (this.plan.exits.replacedThrows(operation)) {
            const signature = this.signature(operation, wayReleased, null);
            this.inside(frame, signature);
        }
        const list = this.plan.releases.of(this.source.code.facts.operations.at(operation).previous);
        return releaseList(frame, this.source, new Lists(this.plan.releases, this.flags), list);
    }

    // The end of a scope: its last operation has completed.
    end(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, last: OperationId): void {
        let next = this.plan.exits.first(last);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!exit.scope.same(scope) || !exit.edge.way.same(wayCompleted)) continue;
            const list = this.plan.releases.of(exit.releases);
            if (list !== 0) this.finish(frame, scope, last, list);
            return;
        }
    }

    private finish(this: mut<Scopes>, frame: mut<Frame>, scope: ScopeId, last: OperationId, list: uint32): void {
        // The value that the scope gives is computed before.
        frame.flush();
        this.close(frame);
        if (this.plan.releases.throws(list)) {
            const signature = this.signature(last, wayReleased, scope);
            this.inside(frame, signature);
        }
        const statements = releaseList(frame, this.source, new Lists(this.plan.releases, this.flags), list);
        include(frame, statements);
    }

    // Before a `Leave`: the releases of all scopes that it leaves, from the inner to the outer ones.
    leaving(this: mut<Scopes>, frame: mut<Frame>, operation: OperationId): void {
        this.flags.on(frame, operation, wayLeft);
        let lists = new Uint32Vector(0xffff_ffff);
        let late: uint32 = 0;
        let next = this.plan.exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            next = this.plan.exits.after(id);
            const exit = this.exit(id);
            if (!exit.edge.way.same(wayLeft)) continue;
            const own = this.plan.releases.of(exit.releases);
            if (own !== 0) lists.append(own);
            const result = failure(this.source.code, exit.edge) ? null : this.plan.exits.late(this.source.code.facts, id);
            if (result !== null) late = this.plan.releases.of(result);
        }
        if (lists.count() === 0) return;
        frame.flush();
        this.close(frame);
        const statements = releaseLists(frame, this.source, new Lists(this.plan.releases, this.flags), lists);
        if (late === 0) return include(frame, statements);
        // The result that nobody gets.
        let releases = releaseList(frame, this.source, new Lists(this.plan.releases, this.flags), late);
        guard(frame, statements, releases);
    }
}
