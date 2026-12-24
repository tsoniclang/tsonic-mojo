import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { BuiltInTarget, type Call, OpenTarget, SlotTarget, ValueTarget } from "@core/call";
import type { InstanceId, InstanceKey } from "@core/key";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { builtError, builtRegExp, builtUnknown, familyList, familyMap, familyPlace, familyText } from "@types/operations";
import { runtimeExchangeplace, runtimeFailure } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { runtimeCall2 } from "./apply.js";
import { valueCall } from "./closure.js";
import { type ExpressionId, invoke, invoke0, reference, typeValue } from "./expression.js";
import type { Frame } from "./frame.js";
import { libraryCall } from "./library.js";
import type { Link } from "./link.js";
import { listCall } from "./list.js";
import { mapCall } from "./map.js";
import { finish, input, passed } from "./operand.js";
import { patternCall } from "./pattern.js";
import { resourceCall } from "./shared.js";
import type { Source } from "./source.js";
import { textCall } from "./text.js";
import { valueType, whichType } from "./typing.js";
import { unknownCall } from "./unknown.js";
import type { Variables } from "./variable.js";
import { viewCall } from "./view.js";

// Which[1](), the first input of every constructor except the first one of its class.
function whichConstructor(link: mut<Link>, id: InstanceId): ExpressionId {
    const number = link.names.constructors.number(id);
    const type = whichType(link, number);
    const callee = typeValue(link.tree, type);
    return invoke0(link.tree, callee);
}

// The function, or the class that a constructor makes an object of.
function calledInstance(link: mut<Link>, id: InstanceId): ExpressionId {
    const object = link.names.constructors.type(id);
    if (object === null) {
        const binding = link.instance(id);
        return reference(link.tree, binding);
    }
    const type = valueType(link, object);
    return typeValue(link.tree, type);
}

// f(a, b), or f(loop, a, b) if the function can start a task or call something that does.
function direct(frame: mut<Frame>, source: Source, operation: Call, id: Id<InstanceKey>): ExpressionId {
    const object = frame.link.names.constructors.type(id);
    const callee = calledInstance(frame.link, id);
    let inputs = new IdList<Expression>();
    if (object !== null && frame.link.names.constructors.number(id) !== 0) inputs.append(whichConstructor(frame.link, id));
    if (source.layout.looped(source.layout.bodies.instance(id))) {
        const loop = frame.loop;
        if (loop === null) throw new Error("A function without the loop calls one that needs it");
        inputs.append(loop);
    }
    const rows = source.program.rows.instances.at(id).signature.inputs;
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        const row = source.program.rows.inputs.at(source.program.rows.pool.at(rows, position));
        inputs.append(passed(frame, source, value, row.type, row.content));
    }
    return invoke(frame.link.tree, callee, inputs);
}

// Failure(text, place)
function failure(frame: mut<Frame>, source: Source, operation: Call, id: OperationId): ExpressionId {
    const text = input(frame, source, operation, 0);
    const place = frame.link.place(source.code.body.rows.operations.at(id).origin);
    return runtimeCall2(frame.link, runtimeFailure, text, place);
}

function exchange(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const place = input(frame, source, operation, 0);
    const next = input(frame, source, operation, 1);
    return runtimeCall2(frame.link, runtimeExchangeplace, place, next);
}

function builtIn(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const family = target.operation.family;
    if (target.operation.same(builtError)) {
        const error = failure(frame, source, operation, id);
        return finish(frame, source, variables, id, error);
    }
    if (family.same(familyList)) return listCall(frame, source, variables, id, operation);
    if (family.same(familyMap)) return mapCall(frame, source, variables, id, operation);
    if (family.same(familyText)) return textCall(frame, source, variables, id, operation);
    if (family.same(builtRegExp.family)) return patternCall(frame, source, variables, id, operation);
    if (family.same(builtUnknown.family)) return unknownCall(frame, source, variables, id, operation);
    if (!family.same(familyPlace)) return resourceCall(frame, source, variables, id, operation);
    const value = exchange(frame, source, operation);
    finish(frame, source, variables, id, value);
}

export function call(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (is<OpenTarget>(target)) throw new Error("A body of an instance has a call of a template");
    if (is<BuiltInTarget>(target)) return builtIn(frame, source, variables, id, operation);
    if (is<SlotTarget>(target)) return viewCall(frame, source, variables, id, operation);
    if (is<ValueTarget>(target)) return valueCall(frame, source, variables, id, operation);
    if (is<Id<InstanceKey>>(target)) {
        const value = direct(frame, source, operation, target);
        return finish(frame, source, variables, id, value);
    }
    libraryCall(frame, source, variables, id, operation);
}
