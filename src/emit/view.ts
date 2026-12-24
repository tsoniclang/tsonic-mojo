import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { InterfaceBuild } from "@core/build";
import { type Call, SlotTarget } from "@core/call";
import type { Constant } from "@core/constant";
import type { OperationId } from "@core/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindInterface } from "@types/domains";
import { memberName } from "../layout/view.js";
import { runtimeNewobject, runtimeObjectof } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { runtimeCall } from "./apply.js";
import { giveLoop, valueOf } from "./closure.js";
import { requirement } from "./dispatch.js";
import { invoke, member } from "./expression.js";
import { type Frame, Result } from "./frame.js";
import { finish, give, input, inputType, passed, taken } from "./operand.js";
import { slotValue } from "./place.js";
import type { Source } from "./source.js";
import { valueType } from "./typing.js";
import type { Variables } from "./variable.js";


// Shape(1, objectof(circle)) for a loan, or Shape(1, newobject(circle^)) for an owner.
export function view(frame: mut<Frame>, source: Source, variables: Variables, operation: InterfaceBuild): void {
    const type = source.slot(operation.result).type;
    const row = source.program.rows.deliveries.at(operation.delivery);
    if (source.layout.views.counts(type) || source.program.types.kind(row.concrete).same(kindInterface)) {
        frame.link.refuse("this value as an interface value");
        return;
    }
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
        frame.link.refuse("a call through an interface without a class");
        return;
    }
    const value = input(frame, source, operation, 0);
    let inputs = new IdList<Expression>();
    giveLoop(frame, inputs, source.layout.requirementLooped(type, target.position));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        const given = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.inputs, position));
        const row = source.program.rows.inputs.at(source.program.rows.pool.at(signature.inputs, position));
        inputs.append(passed(frame, source, given, row.type, row.content));
    }
    const method = member(frame.link.tree, value, memberName(target.position));
    const result = invoke(frame.link.tree, method, inputs);
    finish(frame, source, variables, id, result);
}
