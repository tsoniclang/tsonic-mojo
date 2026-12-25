import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { ByFlag, Either, type Release, type ReleaseStep } from "@core/bodies/release";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Releases } from "@program/targets/releases";
import { runtimeTakefrom } from "../../runtime/catalog.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign, If, Protect, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { runtimeCall } from "../adapters/apply.js";
import { endKnown } from "../types/environment.js";
import { ending } from "./ending.js";
import { type ExpressionId, method0 } from "../frame/expression.js";
import type { Flags } from "./flags.js";
import type { Frame } from "../frame/frame.js";
import { followed, movedOut } from "../slots/moved.js";
import { placeSpot } from "../values/place.js";
import type { Source } from "../frame/source.js";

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

function owner(frame: mut<Frame>, source: Source, step: Release): ExpressionId {
    const place = source.place(step.place);
    const root = place.root;
    if (place.steps.count === 0 && is<Id<Slot>>(root)) {
        const space = frame.space(root);
        if (space !== null) return method0(frame.link.tree, space, "take");
        const variable = frame.variable(root);
        return movedOut(frame.link, step.type, variable);
    }
    const spot = placeSpot(frame, source, step.place);
    const object = source.object;
    if (object !== null && is<Id<Slot>>(root) && root.same(object) && followed(frame.link.tree, spot.value)) return movedOut(frame.link, step.type, spot.value);
    return runtimeCall(frame.link, runtimeTakefrom, spot.value);
}

function release(frame: mut<Frame>, source: Source, plan: Lists, id: Id<ReleaseStep>, step: Release): Statement {
    const value = owner(frame, source, step);
    const loop = frame.loop;
    const known = frame.link.layout.releasing.throws(step.type) ? source.code.end(step.place) : null;
    const call = known === null ? ending(frame.link, step.type, value, loop) : endKnown(frame.link, known, value, loop);
    const condition = step.when;
    if (!is<ByFlag>(condition)) return call;
    let body = new IdList<Statement>();
    const flag = plan.flags.value(condition.flag);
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
        const flag = plan.flags.value(step.flag);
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
