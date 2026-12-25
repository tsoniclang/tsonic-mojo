import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { InterfaceBuild } from "@core/build";
import { type Call, SlotTarget } from "@core/call";
import type { Constant } from "@core/constant";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindSlice } from "@types/domains";
import { readPassing, type TypeId } from "@types/type-rows";
import { plainType } from "../layout/shape.js";
import { memberName } from "../layout/view.js";
import { runtimeForget, runtimeHanded, runtimeNewobject, runtimeNoclass, runtimeObjectof, runtimeViewobject } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { intrinsicNever, intrinsicNoneType } from "../tree/intrinsic.js";
import { Evaluate } from "../tree/statement.js";
import { applied, appliedTo, runtimeCall } from "./apply.js";
import { giveLoop } from "./closure.js";
import { requirement, valueOf } from "./dispatch.js";
import { type ExpressionId, invoke, member } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import { counted } from "./list.js";
import { finish, give, input, inputType, passed, taken } from "./operand.js";
import { slotValue } from "./place.js";
import type { Source } from "./source.js";
import { contentType, inputForm, valueType } from "./typing.js";
import type { Variables } from "./variable.js";


// Indexed(1, viewobject(xs), UInt32(len(xs))): a slice behind an interface. It has no object that could be named.
function sliceView(frame: mut<Frame>, source: Source, operation: InterfaceBuild, type: TypeId, concrete: TypeId): ExpressionId {
    const given = operation.value;
    if (is<Id<Constant>>(given)) throw new Error("A slice is no constant");
    const place = slotValue(frame, source, given);
    const form = contentType(frame.link, concrete, readPassing);
    const kept = frame.keep(place, form);
    const object = runtimeCall(frame.link, runtimeViewobject, kept);
    const count = counted(frame.link, kept);
    const number = frame.link.names.callables.delivery(operation.delivery);
    return valueOf(frame.link, type, number, object, count);
}

// Shape(1, objectof(circle)) for a loan, or Shape(1, newobject(circle^)) for an owner.
function objectView(frame: mut<Frame>, source: Source, operation: InterfaceBuild, type: TypeId): ExpressionId {
    const own = operation.access.owned();
    const given = operation.value;
    const place = own || is<Id<Constant>>(given) ? taken(frame, source, given) : slotValue(frame, source, given);
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, place);
    const number = frame.link.names.callables.delivery(operation.delivery);
    return valueOf(frame.link, type, number, object, null);
}

export function view(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild): void {
    const type = source.slot(operation.result).type;
    const concrete = source.program.rows.deliveries.at(operation.delivery).concrete;
    const slice = source.program.types.kind(concrete).same(kindSlice);
    const value = slice ? sliceView(frame, source, operation, type, concrete) : objectView(frame, source, operation, type);
    if (operation.access.owned() || !source.slot(operation.result).content.mutable()) {
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    // Another class can be stored behind a loan for change, so it is a loan of a variable.
    const form = valueType(frame.link, type);
    const kept = frame.keep(value, form);
    give(frame, source, variables, operation.result, new Result(kept, false));
}

// A call through an interface that no class of the program has. No value has this type, and nothing says the closed types of its
// inputs. Each of them is handed over by itself, so that its owner ends as in every call.
function nobody(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        const given = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        if (is<Id<Constant>>(given)) continue;
        const row = source.slot(given);
        const value = passed(frame, source, given, row.type, row.content);
        const gone = row.content.owned() && !plainType(source.program, row.type);
        const form = inputForm(frame.link, row.type, row.content).type;
        const call = applied(frame.link, gone ? runtimeForget : runtimeHanded, form, value);
        frame.statement(new Evaluate(call, true));
    }
    const result = operation.result;
    const row = result === null ? null : source.slot(result);
    const nothing = source.completes(id) ? intrinsicNoneType : intrinsicNever;
    const form = row === null ? frame.link.plain(nothing) : contentType(frame.link, row.type, row.content);
    return appliedTo(frame.link, runtimeNoclass, form);
}

// shape.call_2(loop, a)
export function viewCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<SlotTarget>(target)) throw new Error("Expected a call through an interface");
    const type = inputType(source, operation, 0);
    const signature = requirement(frame.link, type, target.position);
    if (signature === null) {
        const never = nobody(frame, source, id, operation);
        return finish(frame, source, variables, id, never);
    }
    const value = input(frame, source, operation, 0);
    let inputs = new IdList<Expression>();
    giveLoop(frame, inputs, source.layout.requirementLooped(source.program, type, target.position));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        const given = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        const row = source.program.rows.inputs.at(source.program.rows.pool.at(signature.inputs, position));
        inputs.append(passed(frame, source, given, row.type, row.content));
    }
    const method = member(frame.link.tree, value, memberName(target.position));
    const result = invoke(frame.link.tree, method, inputs);
    finish(frame, source, variables, id, result);
}
