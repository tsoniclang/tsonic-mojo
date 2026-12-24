import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { kindArray, kindList, kindMutex, kindShared } from "@types/domains";
import type { TypeId, TypeRow } from "@types/type-rows";
import { fieldAt, fieldRun } from "../layout/class.js";
import { plainType } from "../layout/shape.js";
import { insideOf } from "../layout/step.js";
import { dispatched, onlyArm, tagged } from "../layout/union.js";
import { concat, decimal } from "../platform/format.js";
import { runtimeAddress, runtimeDroparm, runtimeFailure, runtimeForget, type RuntimeName, runtimePlaceat, runtimeReleases, runtimeSteparray,
    runtimeStepbox, runtimeSteplist, runtimeStepmaybe, runtimeStepmaybebox, runtimeStepshared, runtimeTakefrom,
    runtimeUnionarm } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import type { Expression } from "../tree/expression.js";
import { FunctionItem } from "../tree/item.js";
import { operatorEqual } from "../tree/operator.js";
import { Parameter, Routine } from "../tree/routine.js";
import { Evaluate, Handler, If, Protect, type Statement, Variable, While } from "../tree/statement.js";
import { conventionChange, conventionOwn, Outcome } from "../tree/type.js";
import { applied, runtimeCall } from "./apply.js";
import { containerRelease, ending, stepRelease } from "./ending.js";
import { binary, type ExpressionId, integer, invoke, invoke1, invoke2, member, method0, method1, reference, take,
    typeValue } from "./expression.js";
import { hidden } from "./hidden.js";
import type { Link } from "./link.js";
import { hooked } from "./struct.js";
import { armType, valueType } from "./typing.js";
import { isArm } from "./variant.js";

const runner = "runsteps";

function stepName(number: uint32): string { return concat("step_", decimal(number)); }

// Whether the output releases values of the type by steps.
function used(link: Link, type: TypeId): boolean { return link.layout.steps.at(type) !== null && link.names.structs.uses(type); }

function add(link: mut<Link>, statements: mut<IdList<Statement>>, statement: Statement): void { statements.append(link.tree.addStatement(statement)); }

function call(link: mut<Link>, statements: mut<IdList<Statement>>, value: ExpressionId): void { add(link, statements, new Evaluate(value, true)); }

// The step of one type: `releases` in it, and the value whose step it is.
export class Step {
    link: mut<Link>;
    readonly releases: Id<Binding>;
    readonly type: TypeId;

    constructor(link: mut<Link>, releases: Id<Binding>, type: TypeId) {
        this.link = link;
        this.releases = releases;
        this.type = type;
    }

    list(this: mut<Step>): ExpressionId { return reference(this.link.tree, this.releases); }

    // placeat[T](releases.at)
    place(this: mut<Step>): ExpressionId {
        const list = this.list();
        const at = member(this.link.tree, list, "at");
        const form = valueType(this.link, this.type);
        return applied(this.link, runtimePlaceat, form, at);
    }

    call(this: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId): void { call(this.link, statements, value); }

    // The end of a part in this place: the next entry of the list, or a call.
    end(this: mut<Step>, statements: mut<IdList<Statement>>, type: TypeId, place: ExpressionId): void {
        const number = this.link.layout.steps.at(type);
        if (number === null) {
            const value = runtimeCall(this.link, runtimeTakefrom, place);
            const statement = ending(this.link, type, value, null);
            return add(this.link, statements, statement);
        }
        const list = this.list();
        const callee = member(this.link.tree, list, "into");
        const at = runtimeCall(this.link, runtimeAddress, place);
        const step = integer(this.link.tree, number);
        const value = invoke2(this.link.tree, callee, at, step);
        call(this.link, statements, value);
    }

    // stepmaybe(place, releases, 2)
    each(this: mut<Step>, statements: mut<IdList<Statement>>, name: RuntimeName, place: ExpressionId, inside: TypeId): void {
        const number = this.link.layout.steps.at(inside);
        if (number === null) {
            this.link.refuse("a step of this type");
            return;
        }
        let inputs = new IdList<Expression>();
        inputs.append(place);
        inputs.append(this.list());
        inputs.append(integer(this.link.tree, number));
        const binding = this.link.runtime(name);
        const callee = reference(this.link.tree, binding);
        const value = invoke(this.link.tree, callee, inputs);
        call(this.link, statements, value);
    }
}

// The fields that Mojo would release by itself end before the last planned one.
function drops(step: mut<Step>, statements: mut<IdList<Statement>>): void {
    const count = fieldRun(step.link.program, step.type).count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const field = fieldAt(step.link.program, step.type, position);
        if (!field.content.owned() || plainType(step.link.program, field.type) || step.link.layout.releasing.has(field.type)) continue;
        const place = step.place();
        const inside = member(step.link.tree, place, field.name);
        step.end(statements, field.type, inside);
    }
}

// The parts of a class or a record: the hook, then each planned field, the last one first.
function parts(step: mut<Step>): List<Block> {
    let blocks = createList<Block>();
    const cleanup = step.link.program.rows.cleanup(step.type);
    const hook = cleanup === null ? null : cleanup.hook;
    if (hook !== null && step.link.names.reached(hook)) {
        let statements = new IdList<Statement>();
        const place = step.place();
        const value = hooked(step.link, hook, place, null);
        call(step.link, statements, value);
        appendRow(blocks, step.link.tree.block(statements));
    }
    let last = new IdList<Statement>();
    drops(step, last);
    let first = true;
    for (let position = fieldRun(step.link.program, step.type).count; position > 0; position -= 1) {
        const field = fieldAt(step.link.program, step.type, position - 1);
        const type = field.type;
        if (!field.content.owned() || !step.link.layout.releasing.has(type)) continue;
        if (last.count() !== 0 && !first) {
            appendRow(blocks, step.link.tree.block(last));
            last.clear();
        }
        first = false;
        const place = step.place();
        const inside = member(step.link.tree, place, field.name);
        step.end(last, type, inside);
    }
    if (last.count() !== 0) appendRow(blocks, step.link.tree.block(last));
    return move(blocks);
}

// if releases.part == 0: releases.again(1); … else: …
function branches(step: mut<Step>, blocks: List<Block>): IdList<Statement> {
    let rest: Block | null = null;
    for (let position = rowCount(blocks); position > 0; position -= 1) {
        const block = rowAt(blocks, position - 1);
        if (position === rowCount(blocks)) {
            rest = block;
            continue;
        }
        let statements = new IdList<Statement>();
        const list = step.list();
        const next = integer(step.link.tree, position);
        const again = method1(step.link.tree, list, "again", next);
        call(step.link, statements, again);
        for (let row: uint32 = 0; row < block.count; row += 1) {
            const statement = step.link.tree.statement(block, row);
            add(step.link, statements, statement);
        }
        const yes = step.link.tree.block(statements);
        const other = step.list();
        const part = member(step.link.tree, other, "part");
        const number = integer(step.link.tree, position - 1);
        const test = binary(step.link.tree, operatorEqual, part, number);
        let outer = new IdList<Statement>();
        add(step.link, outer, new If(test, yes, rest));
        rest = step.link.tree.block(outer);
    }
    let result = new IdList<Statement>();
    for (let row: uint32 = 0; rest !== null && row < rest.count; row += 1) {
        const statement = step.link.tree.statement(rest, row);
        add(step.link, result, statement);
    }
    return move(result);
}

// The arm that is there.
function arms(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    for (let position: uint32 = 0; position < step.link.program.types.memberCount(step.type); position += 1) {
        const arm = step.link.program.types.member(step.type, position);
        if (plainType(step.link.program, arm) && !step.link.layout.releasing.has(arm)) continue;
        const union = step.place();
        const words = member(step.link.tree, union, "words");
        const inside = armType(step.link, arm);
        let one = new IdList<Statement>();
        if (step.link.layout.releasing.has(arm)) {
            const place = applied(step.link, runtimeUnionarm, inside, words);
            if (step.link.layout.boxes.has(arm)) step.each(one, runtimeStepbox, place, arm);
            else step.end(one, arm, place);
        } else {
            const drop = applied(step.link, runtimeDroparm, inside, words);
            call(step.link, one, drop);
        }
        const tag = member(step.link.tree, union, "tag");
        const test = isArm(step.link, arm, tag);
        const yes = step.link.tree.block(one);
        add(step.link, result, new If(test, yes, null));
    }
    return move(result);
}

// What a lock protects.
function locked(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    const place = step.place();
    const inside = member(step.link.tree, place, "value");
    const type = step.link.program.types.argument(step.type, 0);
    step.end(result, type, inside);
    return move(result);
}

// What the step of this type does.
function content(step: mut<Step>): IdList<Statement> {
    if (step.link.program.types.kind(step.type).same(kindMutex)) return locked(step);
    if (dispatched(step.link.program.types.kind(step.type))) return hidden(step);
    if (tagged(step.link.program, step.type)) return arms(step);
    const inside = insideOf(step.link.program, step.type);
    if (inside === null) {
        const blocks = parts(step);
        return branches(step, blocks);
    }
    let result = new IdList<Statement>();
    const place = step.place();
    if (step.link.layout.steps.at(inside) === null) {
        const value = runtimeCall(step.link, runtimeTakefrom, place);
        const end = containerRelease(step.link, step.type, inside, value);
        call(step.link, result, end);
        return move(result);
    }
    const kind = step.link.program.types.kind(step.type);
    if (onlyArm(step.link.program, step.type) !== null) {
        const boxed = step.link.layout.boxes.has(inside);
        step.each(result, boxed ? runtimeStepmaybebox : runtimeStepmaybe, place, inside);
    } else if (kind.same(kindList)) step.each(result, runtimeSteplist, place, inside);
    else if (kind.same(kindArray)) step.each(result, runtimeSteparray, place, inside);
    else if (kind.same(kindShared)) step.each(result, runtimeStepshared, place, inside);
    else step.link.refuse("a map in a release by steps");
    return move(result);
}

function releasesInput(link: mut<Link>, binding: Id<Binding>): IdList<Parameter> {
    let inputs = new IdList<Parameter>();
    const type = link.runtimeType(runtimeReleases);
    inputs.append(link.tree.parameters.add(new Parameter(conventionChange, binding, type)));
    return move(inputs);
}

function write(link: mut<Link>, name: string, inputs: IdList<Parameter>, throws: boolean, statements: IdList<Statement>): void {
    const binding = link.common(name);
    const error = throws ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, error), body)));
}

// def step_1(mut releases: Releases) raises Failure
function writeStep(link: mut<Link>, type: TypeId, number: uint32): void {
    const releases = link.tree.bindings.add(new Binding("releases"));
    let step = new Step(link, releases, type);
    const statements = content(step);
    const inputs = releasesInput(step.link, releases);
    write(step.link, stepName(number), inputs, true, statements);
}

// def release_1(var value: Node) raises Failure
function writeRelease(link: mut<Link>, type: TypeId, number: uint32): void {
    const value = link.tree.bindings.add(new Binding("value"));
    const releases = link.tree.bindings.add(new Binding("releases"));
    const form = valueType(link, type);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, value, form)));
    let statements = new IdList<Statement>();
    const held = reference(link.tree, value);
    const at = runtimeCall(link, runtimeAddress, held);
    const step = integer(link.tree, number);
    const list = link.runtimeType(runtimeReleases);
    const callee = typeValue(link.tree, list);
    const first = invoke2(link.tree, callee, at, step);
    add(link, statements, new Variable(releases, list, first));
    let running = new IdList<Statement>();
    const all = reference(link.tree, releases);
    const name = link.common(runner);
    const run = reference(link.tree, name);
    const started = invoke1(link.tree, run, all);
    call(link, running, started);
    const body = link.tree.block(running);
    let end = new IdList<Statement>();
    const last = take(link.tree, held);
    const forget = runtimeCall(link, runtimeForget, last);
    call(link, end, forget);
    if (link.layout.releasing.throws(type)) {
        const last = link.tree.block(end);
        add(link, statements, new Protect(body, null, last));
        return write(link, stepRelease(number), inputs, true, statements);
    }
    // No step of this type fails, but the function for all of them can.
    const failure = link.tree.bindings.add(new Binding("failure"));
    const nothing = new IdList<Statement>();
    const handler = new Handler(failure, link.tree.block(nothing));
    add(link, statements, new Protect(body, handler, null));
    const after = link.tree.statementAt(end.at(0));
    add(link, statements, after);
    write(link, stepRelease(number), inputs, false, statements);
}

// def runsteps(mut releases: Releases) raises Failure: calls the step of each entry until nothing is left.
function writeRunner(link: mut<Link>): void {
    const releases = link.tree.bindings.add(new Binding("releases"));
    let rest: Block | null = null;
    for (let position = link.program.types.count(); position > 0; position -= 1) {
        const type = new Id<TypeRow>(position - 1);
        const number = link.layout.steps.at(type);
        if (number === null || !used(link, type)) continue;
        const list = reference(link.tree, releases);
        const name = link.common(stepName(number));
        const callee = reference(link.tree, name);
        let one = new IdList<Statement>();
        const stepped = invoke1(link.tree, callee, list);
        call(link, one, stepped);
        const yes = link.tree.block(one);
        if (rest === null) {
            rest = yes;
            continue;
        }
        const step = member(link.tree, list, "step");
        const wanted = integer(link.tree, number);
        const test = binary(link.tree, operatorEqual, step, wanted);
        let outer = new IdList<Statement>();
        add(link, outer, new If(test, yes, rest));
        rest = link.tree.block(outer);
    }
    if (rest === null) return;
    const list = reference(link.tree, releases);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const error = reference(link.tree, failure);
    const caught = take(link.tree, error);
    const failed = method1(link.tree, list, "fail", caught);
    let store = new IdList<Statement>();
    call(link, store, failed);
    let inside = new IdList<Statement>();
    const handler = new Handler(failure, link.tree.block(store));
    add(link, inside, new Protect(rest, handler, null));
    let statements = new IdList<Statement>();
    const next = method0(link.tree, list, "next");
    const body = link.tree.block(inside);
    add(link, statements, new While(next, body));
    const finished = method0(link.tree, list, "finish");
    call(link, statements, finished);
    const inputs = releasesInput(link, releases);
    write(link, runner, inputs, true, statements);
}

// The steps of all types of the output that have one, the function that calls them, and the release of a value from outside.
export function writeSteps(link: mut<Link>): void {
    for (let position: uint32 = 0; position < link.program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        const number = link.layout.steps.at(type);
        if (number === null || !used(link, type) || link.refused()) continue;
        if (link.layout.releaseLooped(type)) {
            link.refuse("a release by steps that needs the loop");
            return;
        }
        writeStep(link, type, number);
        writeRelease(link, type, number);
    }
    writeRunner(link);
}
