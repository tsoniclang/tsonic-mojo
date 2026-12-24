import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { InterfaceBuild } from "@core/build";
import { type Call, SlotTarget } from "@core/call";
import type { Constant } from "@core/constant";
import type { Delivery } from "@core/delivery";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindInterface, kindSlice } from "@types/domains";
import { readPassing } from "@types/type-rows";
import { memberName } from "../layout/view.js";
import { runtimeNewobject, runtimeNoclass, runtimeObjectof, runtimeViewobject } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { intrinsicNoneType } from "../tree/intrinsic.js";
import { appliedTo, runtimeCall } from "./apply.js";
import { giveLoop } from "./closure.js";
import { requirement, valueOf } from "./dispatch.js";
import { integer, invoke, member, typeValue } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import { counted } from "./list.js";
import { finish, give, input, inputType, passed, taken } from "./operand.js";
import { slotValue } from "./place.js";
import type { Source } from "./source.js";
import { contentType, valueType } from "./typing.js";
import type { Variables } from "./variable.js";


// Indexed(1, viewobject(xs), UInt32(len(xs))) for a slice, and Indexed(2, objectof(list), 0) for something else behind the same
// interface.
function viewWithCount(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild, row: Delivery): void {
    const type = source.slot(operation.result).type;
    const slice = source.program.types.kind(row.concrete).same(kindSlice);
    const given = operation.value;
    if (operation.access.owned() || source.slot(operation.result).content.mutable() || is<Id<Constant>>(given)) {
        frame.link.refuse("this value behind an interface with slices");
        return;
    }
    const place = slotValue(frame, source, given);
    let inputs = new IdList<Expression>();
    const number = frame.link.names.callables.delivery(operation.delivery);
    inputs.append(integer(frame.link.tree, number));
    if (slice) {
        const form = contentType(frame.link, row.concrete, readPassing);
        const view = frame.keep(place, form);
        inputs.append(runtimeCall(frame.link, runtimeViewobject, view));
        inputs.append(counted(frame.link, view));
    } else {
        inputs.append(runtimeCall(frame.link, runtimeObjectof, place));
        inputs.append(integer(frame.link.tree, 0));
    }
    const struct = valueType(frame.link, type);
    const formRow = typeValue(frame.link.tree, struct);
    const value = invoke(frame.link.tree, formRow, inputs);
    give(frame, source, variables, operation.result, new Result(value, false));
}

// Shape(1, objectof(circle)) for a loan, or Shape(1, newobject(circle^)) for an owner.
export function view(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild): void {
    const type = source.slot(operation.result).type;
    const row = source.program.rows.deliveries.at(operation.delivery);
    const kind = source.program.types.kind(row.concrete);
    if (kind.same(kindInterface)) {
        throw new Error("Expected a value of a class behind the interface");
    }
    if (source.layout.views.counts(type)) return viewWithCount(frame, source, variables, operation, row);
    const own = operation.access.owned();
    const given = operation.value;
    const place = own || is<Id<Constant>>(given) ? taken(frame, source, given) : slotValue(frame, source, given);
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, place);
    const number = frame.link.names.callables.delivery(operation.delivery);
    const value = valueOf(frame.link, type, number, object);
    if (own || !source.slot(operation.result).content.mutable()) {
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    // Another class can be stored behind a loan for change, so it is a loan of a variable.
    const form = valueType(frame.link, type);
    const kept = frame.keep(value, form);
    give(frame, source, variables, operation.result, new Result(kept, false));
}

// shape.call_2(loop, a)
export function viewCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<SlotTarget>(target)) throw new Error("Expected a call through an interface");
    const type = inputType(source, operation, 0);
    const signature = requirement(frame.link, type, target.position);
    if (signature === null) {
        // No value has this type.
        const result = operation.result;
        const row = result === null ? null : source.slot(result);
        const form = row === null ? frame.link.plain(intrinsicNoneType) : contentType(frame.link, row.type, row.content);
        const never = appliedTo(frame.link, runtimeNoclass, form);
        finish(frame, source, variables, id, never);
        return;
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
