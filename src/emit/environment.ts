import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Body } from "@core/body";
import type { ClosureBuild } from "@core/build";
import type { Closure } from "@core/function";
import type { ClosureId } from "@core/key";
import type { Slot } from "@core/slot";
import type { Verified } from "@core/verified";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { Layout } from "../layout/layout.js";
import { concat, decimal } from "../platform/format.js";
import { runtimeFailure } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import type { Expression } from "../tree/expression.js";
import { copyNever, FunctionItem, Method, StructEnd, StructField, StructForm, StructItem } from "../tree/item.js";
import { Parameter, Routine } from "../tree/routine.js";
import { conventionEnd, conventionRead, Outcome, Type } from "../tree/type.js";
import { writeBody } from "./body.js";
import { Endings } from "./ending.js";
import { type ExpressionId, invoke, load, member, named, reference, typeValue } from "./expression.js";
import { behind, Frame } from "./frame.js";
import type { Link } from "./link.js";
import { heldAs, stored } from "./operand.js";
import { Plan } from "./plan.js";
import { Source } from "./source.js";
import { endField, loopParameter } from "./struct.js";
import { changesLoans, contentType, origin, pointerTo, readsLoans } from "./typing.js";


// The name of a capture in the source.
function wantedName(program: Program, id: ClosureId, position: uint32): string | null {
    const name = captureSlot(program, id, position).name;
    return name === null ? null : name.text;
}

// The name of a capture in the struct: the one in the source, or one with its position.
export function captureName(program: Program, id: ClosureId, position: uint32): string {
    const other = concat("capture_", decimal(position));
    const wanted = wantedName(program, id, position);
    if (wanted === null) return other;
    for (let index: uint32 = 0; index < position; index += 1) {
        const before = wantedName(program, id, index);
        if (before !== null && before === wanted) return other;
    }
    return wanted;
}

export function captureSlot(program: Program, id: ClosureId, position: uint32): Slot {
    const body: borrow<Body> = program.rows.closures.at(id).code.body;
    return body.rows.slots.at(body.rows.pool.at<Slot>(body.captures, position));
}

export function captureCount(program: Program, id: ClosureId): uint32 { return program.rows.closures.at(id).code.body.captures.count; }

// Whether the struct has a parameter for loans for reading, or for change.
function lends(link: Link, id: ClosureId, change: boolean): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (!slot.content.owned() && slot.content.mutable() === change) return true;
        if (change ? changesLoans(link, slot.type) : readsLoans(link, slot.type)) return true;
    }
    return false;
}

// add_captures[ImmUnsafeAnyOrigin]
export function environmentType(link: mut<Link>, id: ClosureId): Id<Type> {
    const binding = link.environment(id);
    let inputs = new IdList<Type>();
    if (lends(link, id, false)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (lends(link, id, true)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// Whether something in it has a planned release, and whether that can fail or needs the loop.
export function endsPlanned(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.has(slot.type)) return true;
    }
    return false;
}

export function endsLooped(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.has(slot.type) && link.layout.releaseLooped(slot.type)) return true;
    }
    return false;
}

export function endsThrowing(link: Link, id: ClosureId): boolean {
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        if (slot.content.owned() && link.layout.releasing.throws(slot.type)) return true;
    }
    return false;
}

// def release(deinit self): the captures with a planned release, the last one first.
function releasing(link: mut<Link>, id: ClosureId): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    const loop = endsLooped(link, id) ? loopParameter(link, inputs) : null;
    for (let position = captureCount(link.program, id); position > 0; position -= 1) {
        const slot = captureSlot(link.program, id, position - 1);
        if (!slot.content.owned() || !link.layout.releasing.has(slot.type)) continue;
        const name = captureName(link.program, id, position - 1);
        endField(link, endings, name, slot.type, loop);
    }
    const statements = endings.finish(link);
    const body = link.tree.block(statements);
    const error = endsThrowing(link, id) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    return new Method("release", conventionEnd, null, new Routine(parameters, new Outcome(null, error), body));
}

// The struct with a field for each capture.
function writeEnvironment(link: mut<Link>, id: ClosureId): void {
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < captureCount(link.program, id); position += 1) {
        const slot = captureSlot(link.program, id, position);
        const form = contentType(link, slot.type, slot.content);
        rows.append(link.tree.fields.add(new StructField(captureName(link.program, id, position), form)));
    }
    link.inside = false;
    const binding = link.environment(id);
    let methods = new IdList<Method>();
    const planned = endsPlanned(link, id);
    if (planned) {
        const method = releasing(link, id);
        methods.append(link.tree.methods.add(method));
    }
    const form = new StructForm(lends(link, id, false), lends(link, id, true), copyNever, planned ? new StructEnd(null, null) : null);
    const fields = link.tree.fields.run(rows);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, fields, functions));
}

// def add_closure(env: Pointer[add_captures[…], MutUnsafeAnyOrigin], n: Int32) raises Failure -> Int32
function writeCode(link: mut<Link>, program: Program, layout: Layout, id: ClosureId): void {
    const closure: borrow<Closure> = program.rows.closures.at(id);
    const code: borrow<Verified> = closure.code;
    const source = new Source(program, layout, code, layout.bodies.closure(id));
    const plan = new Plan(source);
    const callee = link.closure(id);
    let frame = new Frame(link, code.body.rows.slots.count());
    let extra = new IdList<Parameter>();
    if (captureCount(program, id) !== 0) {
        const given = frame.link.tree.bindings.add(new Binding("captured"));
        const target = environmentType(frame.link, id);
        const form = pointerTo(frame.link, target, true);
        extra.append(frame.link.tree.parameters.add(new Parameter(conventionRead, given, form)));
        const pointer = reference(frame.link.tree, given);
        for (let position: uint32 = 0; position < captureCount(program, id); position += 1) {
            const slot = code.body.rows.pool.at<Slot>(code.body.captures, position);
            const row = source.slot(slot);
            const all = load(frame.link.tree, pointer, true);
            const field = member(frame.link.tree, all, captureName(program, id, position));
            const held = heldAs(frame.link, row.type, row.content);
            const place = behind(frame.link.tree, field, held);
            frame.settle(slot, place);
        }
    }
    const routine = writeBody(frame, source, plan, closure.signature.result, extra);
    link.item(new FunctionItem(callee, routine));
}

// An arrow of the program: what it captures, and its code.
export function writeClosure(link: mut<Link>, program: Program, layout: Layout, id: ClosureId): void {
    if (captureCount(program, id) !== 0) writeEnvironment(link, id);
    if (!link.refused()) writeCode(link, program, layout, id);
}

// add_captures(count=lend(count), name=name^)
export function captured(frame: mut<Frame>, source: Source, operation: ClosureBuild): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.captures.count; position += 1) {
        const value = source.code.body.rows.captures.at(source.code.body.rows.pool.at(operation.captures, position)).value;
        const slot = captureSlot(source.program, operation.body, position);
        const given = stored(frame, source, value, slot.type, slot.content);
        inputs.append(named(frame.link.tree, captureName(source.program, operation.body, position), given));
    }
    const type = environmentType(frame.link, operation.body);
    const callee = typeValue(frame.link.tree, type);
    return invoke(frame.link.tree, callee, inputs);
}
