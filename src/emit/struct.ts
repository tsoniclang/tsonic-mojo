import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { InstanceId } from "@core/key";
import { move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { TypeId } from "@types/type-rows";
import { emptyField, fieldAt, fieldRun } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { runtimeFailure, runtimePlaceas, runtimePlanned, runtimeValueas } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { type Expression, receiver } from "../tree/expression.js";
import { intrinsicUInt8 } from "../tree/intrinsic.js";
import { type CopyForm, copyNever, copyWritten, Method, StructEnd, StructField, StructForm, StructItem } from "../tree/item.js";
import { Parameter, Routine } from "../tree/routine.js";
import { Evaluate } from "../tree/statement.js";
import { conventionEnd, conventionMake, conventionRead, Outcome, type Type } from "../tree/type.js";
import { applied } from "./apply.js";
import { instanceBody } from "./body.js";
import { ending, Endings, planned } from "./ending.js";
import { type ExpressionId, invoke, member, reference } from "./expression.js";
import type { Link } from "./link.js";
import { movedOut } from "./operand.js";
import { changesLoans, contentType, loopInput, readsLoans, valueType, whichType } from "./typing.js";

// The head of the struct of a type.
export function structForm(link: mut<Link>, type: TypeId, copies: CopyForm): StructForm {
    let end: StructEnd | null = null;
    if (link.layout.releasing.has(type)) {
        const plain = planned(link, type);
        const trait = plain ? link.runtime(runtimePlanned) : null;
        const error = plain && link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
        end = new StructEnd(trait, error);
    }
    return new StructForm(readsLoans(link, type), changesLoans(link, type), copies, end);
}

// The fields in the order of the program. A class without fields has one byte, so that every object has an address of its own.
function fields(link: mut<Link>, type: TypeId): IdList<StructField> {
    const count = fieldRun(link.program, type).count;
    let rows = new IdList<StructField>();
    link.inside = true;
    for (let position: uint32 = 0; position < count; position += 1) {
        const field = fieldAt(link.program, type, position);
        const form = contentType(link, field.type, field.content);
        rows.append(link.tree.fields.add(new StructField(field.name, form)));
    }
    if (count === 0) {
        const nothing = link.plain(intrinsicUInt8);
        rows.append(link.tree.fields.add(new StructField(emptyField, nothing)));
    }
    link.inside = false;
    return move(rows);
}

// The object as the functions of the program take it, with the wildcards for its loans.
function object(link: mut<Link>, type: TypeId): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    if (!readsLoans(link, type) && !changesLoans(link, type)) return self;
    const form = valueType(link, type);
    return applied(link, runtimePlaceas, form, self);
}

// The call of a hook.
export function hooked(link: mut<Link>, hook: InstanceId, value: ExpressionId, loop: ExpressionId | null): ExpressionId {
    const binding = link.instance(hook);
    const callee = reference(link.tree, binding);
    let inputs = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(hook))) {
        if (loop === null) return link.refuse("a hook that needs the loop");
        inputs.append(loop);
    }
    inputs.append(value);
    return invoke(link.tree, callee, inputs);
}

// The loop of the thread as an input.
export function loopParameter(link: mut<Link>, inputs: mut<IdList<Parameter>>): ExpressionId {
    const binding = link.tree.bindings.add(new Binding("loop"));
    const form = loopInput(link);
    inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    return reference(link.tree, binding);
}

// The end of a field with a planned release.
export function endField(link: mut<Link>, endings: mut<Endings>, name: string, type: TypeId, loop: ExpressionId | null): void {
    const self = link.tree.expressions.add(receiver);
    const place = member(link.tree, self, name);
    const moved = movedOut(link, type, place);
    // A step of the program takes the value with the wildcards for its loans.
    const loans = link.layout.steps.at(type) !== null && (readsLoans(link, type) || changesLoans(link, type));
    const form = valueType(link, type);
    const value = loans ? applied(link, runtimeValueas, form, moved) : moved;
    const statement = ending(link, type, value, loop);
    const throws = link.layout.releasing.throws(type);
    endings.add(link, statement, throws);
}

// def release(deinit self) raises Failure: the hook, then the planned fields, the last one first. Mojo releases the others at the end.
function releasing(link: mut<Link>, type: TypeId): Method {
    let endings = new Endings();
    let inputs = new IdList<Parameter>();
    let loop: ExpressionId | null = null;
    if (link.layout.releaseLooped(type)) loop = loopParameter(link, inputs);
    const cleanup = link.program.rows.cleanup(type);
    const hook = cleanup === null ? null : cleanup.hook;
    if (hook !== null && link.names.reached(hook)) {
        const value = object(link, type);
        const call = hooked(link, hook, value, loop);
        const throws = link.layout.releasing.hookThrows(type);
        endings.add(link, new Evaluate(call, true), throws);
    }
    for (let position = fieldRun(link.program, type).count; position > 0; position -= 1) {
        const field = fieldAt(link.program, type, position - 1);
        const inside = field.type;
        if (!field.content.owned() || !link.layout.releasing.has(inside)) continue;
        endField(link, endings, field.name, inside, loop);
    }
    const statements = endings.finish(link);
    const body = link.tree.block(statements);
    const error = link.layout.releasing.throws(type) ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    return new Method("release", conventionEnd, null, new Routine(parameters, new Outcome(null, error), body));
}

// def __init__(out self, which: Which[1], …)
function making(link: mut<Link>, program: Program, layout: Layout, id: InstanceId, type: TypeId): Method {
    const number = link.names.constructors.number(id);
    let extra = new IdList<Parameter>();
    if (number !== 0) {
        const binding = link.tree.bindings.add(new Binding("which"));
        const which = whichType(link, number);
        extra.append(link.tree.parameters.add(new Parameter(conventionRead, binding, which)));
    }
    const routine = instanceBody(link, program, layout, id, extra);
    const loans = readsLoans(link, type) || changesLoans(link, type);
    const self: Id<Type> | null = loans ? valueType(link, type) : null;
    return new Method("__init__", conventionMake, self, routine);
}

// The struct of a class or a record, with its constructors and its release.
export function writeStruct(link: mut<Link>, program: Program, layout: Layout, type: TypeId): void {
    const binding = link.struct(type);
    // Mojo copies the constants of a module into static memory.
    const copies = link.program.copies(type) || link.layout.bits.has(type) ? copyWritten : copyNever;
    const form = structForm(link, type, copies);
    const rows = fields(link, type);
    let methods = new IdList<Method>();
    for (let next = link.names.constructors.first(type); next !== null; next = link.names.constructors.after(next)) {
        const method = making(link, program, layout, next, type);
        methods.append(link.tree.methods.add(method));
    }
    if (link.layout.releasing.has(type) && link.layout.steps.at(type) === null) {
        const method = releasing(link, type);
        methods.append(link.tree.methods.add(method));
    }
    const all = link.tree.fields.run(rows);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions));
}
