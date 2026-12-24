import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { Uint32Vector } from "@base/uint32-vector";
import { move, type mut, type uint32 } from "@platform/core";
import { kindArray, kindCallable, kindGuard, kindInterface, kindList, kindMap, kindShared, kindWeak, steps } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { ownStruct } from "../layout/class.js";
import { foreign } from "../layout/release.js";
import { insideOf } from "../layout/step.js";
import { onlyArm } from "../layout/union.js";
import { concat, decimal } from "../platform/format.js";
import { runtimeDropshared, runtimeDropweak, runtimeFailure, type RuntimeName, runtimeReleasearray, runtimeReleaselist, runtimeReleasemap,
    runtimeReleasemaybe, runtimeReleaseshared } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { intrinsicOptional } from "../tree/intrinsic.js";
import { absent } from "../tree/literal.js";
import { operatorIsNot } from "../tree/operator.js";
import { Assign, Evaluate, Handler, If, Protect, Raise, type Statement, Variable } from "../tree/statement.js";
import { runtimeCall } from "./apply.js";
import { binary, type ExpressionId, invoke1, method0, method1, reference, take } from "./expression.js";
import type { Link } from "./link.js";
import { finish } from "./operand.js";
import { typeOf1 } from "./typing.js";

// The name of the function that releases a value by steps.
export function stepRelease(number: uint32): string { return concat("release_", decimal(number)); }

// Whether a value of the type has a function `release` without inputs, as the containers of the runtime call it.
export function planned(link: Link, type: TypeId): boolean {
    if (!link.layout.releasing.has(type) || link.layout.releaseLooped(type) || link.layout.steps.at(type) !== null) return false;
    return ownStruct(link.program, type) || link.program.types.kind(type).same(kindGuard);
}

function container(link: Link, type: TypeId): RuntimeName | null {
    const kind = link.program.types.kind(type);
    if (kind.same(kindList)) return runtimeReleaselist;
    if (kind.same(kindArray)) return runtimeReleasearray;
    if (kind.same(kindMap)) return runtimeReleasemap;
    if (kind.same(kindShared)) return runtimeReleaseshared;
    return onlyArm(link.program, type) === null ? null : runtimeReleasemaybe;
}

// The call that ends a value with a planned release. `value` is moved into it.
export function released(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    const looped = link.layout.releaseLooped(type);
    const step = link.layout.steps.at(type);
    if (step !== null) {
        if (looped) return link.refuse("a release by steps that needs the loop");
        const name = link.common(stepRelease(step));
        const callee = reference(link.tree, name);
        return invoke1(link.tree, callee, value);
    }
    const kind = link.program.types.kind(type);
    if (ownStruct(link.program, type) || kind.same(kindGuard)) {
        return loop !== null && looped ? method1(link.tree, value, "release", loop) : method0(link.tree, value, "release");
    }
    if (kind.same(kindCallable) || kind.same(kindInterface) || steps(kind)) {
        if (loop === null) return link.refuse("a release that needs the loop");
        return method1(link.tree, value, steps(kind) ? "close" : "release", loop);
    }
    if (kind.same(kindWeak)) return runtimeCall(link, runtimeDropweak, value);
    const inside = insideOf(link.program, type);
    return inside === null ? link.refuse("the release of this value") : containerRelease(link, type, inside, value);
}

// The call of the runtime that releases the values in a container, for values with a function `release`.
export function containerRelease(link: mut<Link>, type: TypeId, inside: TypeId, value: ExpressionId): ExpressionId {
    const name = container(link, type);
    if (name === null) return link.refuse("the release of this value");
    if (link.program.types.kind(type).same(kindShared) && !link.layout.releasing.has(inside)) return runtimeCall(link, runtimeDropshared, value);
    return planned(link, inside) ? runtimeCall(link, name, value) : link.refuse("a release in a container that needs the loop");
}

// The statement that ends an owner. What Mojo releases by itself is only taken out of its place.
export function ending(link: mut<Link>, type: TypeId, value: ExpressionId, loop: ExpressionId | null): Statement {
    if (!link.layout.releasing.has(type) || foreign(link.program, type)) return new Evaluate(value, false);
    return new Evaluate(released(link, type, value, loop), true);
}

// The steps of a release that ends its own object. A `finally` cannot use the parts of such an object, so each step that can fail
// keeps its error, and the last one goes on.
export class Endings {
    private statements: IdList<Statement>;
    private throwing: Uint32Vector;

    constructor() {
        this.statements = new IdList<Statement>();
        this.throwing = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Endings>, link: mut<Link>, statement: Statement, throws: boolean): void {
        this.statements.append(link.tree.addStatement(statement));
        this.throwing.append(throws ? 1 : 0);
    }

    count(): uint32 { return this.statements.count(); }

    // Whether something follows a step that can fail.
    private protects(): boolean {
        for (let position: uint32 = 0; position + 1 < this.throwing.count(); position += 1) if (this.throwing.at(position) !== 0) return true;
        return false;
    }

    finish(link: mut<Link>): IdList<Statement> {
        let result = new IdList<Statement>();
        if (!this.protects()) {
            for (let position: uint32 = 0; position < this.statements.count(); position += 1) result.append(this.statements.at(position));
            return move(result);
        }
        const pending = link.tree.bindings.add(new Binding("pending"));
        const failure = link.runtimeType(runtimeFailure);
        const type = typeOf1(link, intrinsicOptional, failure);
        const nothing = link.tree.expressions.add(absent);
        result.append(link.tree.addStatement(new Variable(pending, type, nothing)));
        for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
            const step = this.statements.at(position);
            result.append(this.throwing.at(position) === 0 ? step : kept(link, step, pending));
        }
        const held = reference(link.tree, pending);
        const none = link.tree.expressions.add(absent);
        const test = binary(link.tree, operatorIsNot, held, none);
        const again = reference(link.tree, pending);
        const last = method0(link.tree, again, "unsafe_take");
        let raise = new IdList<Statement>();
        raise.append(link.tree.addStatement(new Raise(last)));
        const yes = link.tree.block(raise);
        result.append(link.tree.addStatement(new If(test, yes, null)));
        return move(result);
    }
}

// try: step
// except failure: pending = failure^
function kept(link: mut<Link>, step: Id<Statement>, pending: Id<Binding>): Id<Statement> {
    let inside = new IdList<Statement>();
    inside.append(step);
    const body = link.tree.block(inside);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const target = reference(link.tree, pending);
    const caught = reference(link.tree, failure);
    const value = take(link.tree, caught);
    let store = new IdList<Statement>();
    store.append(link.tree.addStatement(new Assign(target, value)));
    const handler = new Handler(failure, link.tree.block(store));
    return link.tree.addStatement(new Protect(body, handler, null));
}
