import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { ClosureBuild } from "@core/build";
import { type Call, ValueTarget } from "@core/call";
import { CallableConstant, type Constant, type ConstantId } from "@core/constant";
import type { BodyId, ClosureKey, InstanceKey } from "@core/key";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { TypeId } from "@types/type-rows";
import { runtimeKnown, runtimeNewobject, runtimeNoobject, runtimeObjectof } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { applied, runtimeCall } from "./apply.js";
import { objectName } from "./dispatch.js";
import { captureCount, captured, environmentType } from "./environment.js";
import { type ExpressionId, integer, invoke, invoke0, invoke2, member, reference, typeValue } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import type { Link } from "./link.js";
import { finish, give, passed, taken } from "./operand.js";
import type { Source } from "./source.js";
import { valueType } from "./typing.js";
import type { Variables } from "./variable.js";


// Function_3(1, object): the value of a function type or of an interface.
export function valueOf(link: mut<Link>, type: TypeId, number: uint32, object: ExpressionId): ExpressionId {
    const form = valueType(link, type);
    const callee = typeValue(link.tree, form);
    const code = integer(link.tree, number);
    return invoke2(link.tree, callee, code, object);
}

// A function that has captured nothing.
export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    const binding = link.runtime(runtimeNoobject);
    const callee = reference(link.tree, binding);
    const nothing = invoke0(link.tree, callee);
    return valueOf(link, type, number, nothing);
}

// Function_3(1, objectof(environment)) with the environment in the frame, or Function_3(1, newobject(add_captures(…))).
export function closure(frame: mut<Frame>, source: Source, variables: Variables, operation: ClosureBuild): void {
    const type = source.slot(operation.result).type;
    const number = frame.link.names.callables.closure(operation.body);
    if (operation.captures.count === 0) {
        const value = plainFunction(frame.link, type, number);
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    const environment = captured(frame, source, operation);
    const own = source.layout.environments.block(operation.body);
    let place = environment;
    if (!own) {
        const form = environmentType(frame.link, operation.body);
        place = frame.keep(environment, form);
    }
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, place);
    const value = valueOf(frame.link, type, number, object);
    give(frame, source, variables, operation.result, new Result(value, false));
}

// The loop of the thread as the first input of a call that needs it.
export function giveLoop(frame: Frame, inputs: mut<IdList<Expression>>, looped: boolean): void {
    if (!looped) return;
    const loop = frame.loop;
    if (loop === null) throw new Error("A function without the loop calls one that needs it");
    inputs.append(loop);
}

// The function behind a value that the compiler has followed. Its environment and the loop are its first inputs.
function knownFunction(frame: mut<Frame>, source: Source, body: BodyId, value: ExpressionId, inputs: mut<IdList<Expression>>): ExpressionId {
    if (is<Id<InstanceKey>>(body)) {
        giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.instance(body)));
        const binding = frame.link.instance(body);
        return reference(frame.link.tree, binding);
    }
    if (captureCount(source.program, body) !== 0) {
        const type = environmentType(frame.link, body);
        const object = member(frame.link.tree, value, objectName);
        inputs.append(applied(frame.link, runtimeKnown, type, object));
    }
    giveLoop(frame, inputs, source.layout.looped(source.layout.bodies.closure(body)));
    const binding = frame.link.closure(body);
    return reference(frame.link.tree, binding);
}

// f.call(loop, a, b), or a direct call if it is known which function the value is
export function valueCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<ValueTarget>(target)) throw new Error("Expected a call of a function value");
    const callee = target.callee;
    const type = is<Id<Constant>>(callee) ? callableType(source.program, callee) : source.slot(callee).type;
    const value = taken(frame, source, callee);
    let inputs = new IdList<Expression>();
    const known = target.known;
    const body = is<Id<InstanceKey>>(known) || is<Id<ClosureKey>>(known) ? known : null;
    let method: ExpressionId = value;
    if (body === null) {
        giveLoop(frame, inputs, source.layout.valueLooped(type));
        method = member(frame.link.tree, value, "call");
    } else method = knownFunction(frame, source, body, value, inputs);
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const given = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        const input = source.program.types.input(type, position);
        inputs.append(passed(frame, source, given, input.type, input.access));
    }
    const result = invoke(frame.link.tree, method, inputs);
    finish(frame, source, variables, id, result);
}

function callableType(program: Program, id: ConstantId): TypeId {
    const constant = program.rows.constants.at(id);
    if (!is<CallableConstant>(constant)) throw new Error("Expected a function");
    return constant.type;
}
