import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { Uint32Vector } from "@base/uint32-vector";
import { ByFlag, Either, type Release, type ReleaseStep } from "@core/release";
import type { Slot } from "@core/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Releases } from "@program/releases";
import { kindArray, kindCallable, kindGuard, kindInterface, kindList, kindMap, kindShared, kindWeak, steps } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { ownStruct } from "../layout/class.js";
import { foreign } from "../layout/release.js";
import { onlyArm } from "../layout/union.js";
import { runtimeDropshared, runtimeDropweak, type RuntimeName, runtimeReleasearray, runtimeReleaselist, runtimeReleasemap, runtimeReleasemaybe,
    runtimeReleaseshared, runtimeTakefrom } from "../runtime/catalog.js";
import { TruthLiteral } from "../tree/literal.js";
import { Assign, Evaluate, If, Protect, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { type ExpressionId, method0, method1, take } from "./expression.js";
import type { Flags } from "./flags.js";
import type { Frame } from "./frame.js";
import type { Link } from "./link.js";
import { placeSpot, runtimeCall } from "./place.js";
import type { Source } from "./source.js";

// The lists of a body and its flags.
export class Lists {
    readonly releases: borrow<Releases, releases>;
    readonly flags: borrow<Flags, flags>;

    constructor(releases: Releases, flags: Flags) {
        this.releases = releases;
        this.flags = flags;
    }
}

// Statements of which some can fail. The others run in any case.
export class Chain {
    private statements: IdList<Statement>;
    private throwing: Uint32Vector;

    constructor() {
        this.statements = new IdList<Statement>();
        this.throwing = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Chain>, tree: mut<Tree>, statement: Statement, throws: boolean): void {
        this.statements.append(tree.addStatement(statement));
        this.throwing.append(throws ? 1 : 0);
    }

    include(this: mut<Chain>, statement: Id<Statement>, throws: boolean): void {
        this.statements.append(statement);
        this.throwing.append(throws ? 1 : 0);
    }

    finish(tree: mut<Tree>): IdList<Statement> {
        let rest = new IdList<Statement>();
        // The statements after the last one that can fail, in reverse order.
        for (let position = this.statements.count(); position > 0; position -= 1) {
            const next = this.statements.at(position - 1);
            if (this.throwing.at(position - 1) !== 0 && rest.count() !== 0) {
                rest.reverse();
                const after = tree.block(rest);
                let one = new IdList<Statement>();
                one.append(next);
                const body = tree.block(one);
                rest.clear();
                rest.append(tree.addStatement(new Protect(body, null, after)));
            } else rest.append(next);
        }
        rest.reverse();
        return move(rest);
    }
}

// Whether a value of the type has a function `release` without inputs, as the containers of the runtime call it.
export function planned(link: Link, type: TypeId): boolean {
    if (!link.layout.releasing.has(type) || link.layout.releaseLooped(type)) return false;
    return ownStruct(link.program, type) || link.program.types.kind(type).same(kindGuard);
}

function container(link: Link, type: TypeId): RuntimeName | null {
    const kind = link.program.types.kind(type);
    if (kind.same(kindList)) return runtimeReleaselist;
    if (kind.same(kindArray)) return runtimeReleasearray;
    if (kind.same(kindMap)) return runtimeReleasemap;
    return onlyArm(link.program, type) === null ? null : runtimeReleasemaybe;
}

function inside(link: Link, type: TypeId): TypeId {
    const arm = onlyArm(link.program, type);
    if (arm !== null) return arm;
    return link.program.types.argument(type, link.program.types.kind(type).same(kindMap) ? 1 : 0);
}

// The call that ends a value with a planned release. `value` is moved into it.
export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    const kind = link.program.types.kind(type);
    if (ownStruct(link.program, type) || kind.same(kindGuard)) {
        return loop !== null && link.layout.releaseLooped(type) ? method1(link.tree, value, "release", loop) : method0(link.tree, value, "release");
    }
    if (kind.same(kindCallable) || kind.same(kindInterface) || steps(kind)) {
        if (loop === null) return link.refuse("a release that needs the loop");
        return method1(link.tree, value, steps(kind) ? "close" : "release", loop);
    }
    if (kind.same(kindWeak)) return runtimeCall(link, runtimeDropweak, value);
    const name = container(link, type);
    if (name !== null) {
        const part = inside(link, type);
        return planned(link, part) ? runtimeCall(link, name, value) : link.refuse("the release of a container in a container");
    }
    if (!kind.same(kindShared)) return link.refuse("the release of this value");
    const payload = link.program.types.argument(type, 0);
    if (!link.layout.releasing.has(payload)) return runtimeCall(link, runtimeDropshared, value);
    return planned(link, payload) ? runtimeCall(link, runtimeReleaseshared, value) : link.refuse("the release of a container in a Shared");
}

// The statement that ends an owner. What Mojo releases by itself is only taken out of its place.
export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    if (!link.layout.releasing.has(type) || foreign(link.program, type)) return new Evaluate(value, false);
    return new Evaluate(released(link, type, value, loop), true);
}

function owner(frame: mut<Frame>, source: Source, step: Release): ExpressionId {
    const place = source.place(step.place);
    const root = place.root;
    if (place.steps.count === 0 && is<Id<Slot>>(root)) {
        const space = frame.space(root);
        if (space !== null) return method0(frame.link.tree, space, "take");
        const variable = frame.variable(root);
        return take(frame.link.tree, variable);
    }
    const spot = placeSpot(frame, source, step.place);
    return runtimeCall(frame.link, runtimeTakefrom, spot.value);
}

function release(frame: mut<Frame>, source: Source, plan: Lists, id: Id<ReleaseStep>, step: Release): Statement {
    const value = owner(frame, source, step);
    const loop = frame.loop;
    const call = ending(frame.link, step.type, value, loop);
    const condition = step.when;
    if (!is<ByFlag>(condition)) return call;
    let body = new IdList<Statement>();
    const flag = plan.flags.value(frame.link.tree, condition.flag);
    // The flag can be read again after a release on the exit of an inner scope.
    if (plan.flags.readAgain(id)) {
        const no = frame.link.tree.expressions.add(new TruthLiteral(false));
        body.append(frame.link.tree.addStatement(new Assign(flag, no)));
    }
    body.append(frame.link.tree.addStatement(call));
    const block = frame.link.tree.block(body);
    return new If(flag, block, null);
}

function append(frame: mut<Frame>, source: Source, plan: Lists, chain: mut<Chain>, list: uint32): void {
    for (let at = list; at !== 0; at = plan.releases.rest(at)) {
        const id = plan.releases.first(at);
        const step = source.code.facts.releases.at(id);
        const throws = plan.releases.fails(id);
        if (!is<Either>(step)) {
            const row = release(frame, source, plan, id, step);
            chain.add(frame.link.tree, row, throws);
            continue;
        }
        const first = releaseList(frame, source, plan, plan.releases.of(step.first));
        const second = releaseList(frame, source, plan, plan.releases.of(step.second));
        const yes = frame.link.tree.block(first);
        const no = frame.link.tree.block(second);
        const flag = plan.flags.value(frame.link.tree, step.flag);
        chain.add(frame.link.tree, new If(flag, yes, second.count() === 0 ? null : no), throws);
    }
}

// The statements of one list.
export function releaseList(frame: mut<Frame>, source: Source, plan: Lists, list: uint32): IdList<Statement> {
    let chain = new Chain();
    append(frame, source, plan, chain, list);
    return chain.finish(frame.link.tree);
}

// The lists of several scopes, the inner one first.
export function releaseLists(frame: mut<Frame>, source: Source, plan: Lists, lists: Uint32Vector): IdList<Statement> {
    let chain = new Chain();
    for (let position: uint32 = 0; position < lists.count(); position += 1) append(frame, source, plan, chain, lists.at(position));
    return chain.finish(frame.link.tree);
}
