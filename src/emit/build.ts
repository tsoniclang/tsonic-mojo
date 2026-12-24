import { ArrayBuild, ArrayFill, Begin, type Build, Complete, InterfaceBuild, Join, Widen } from "@core/build";
import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { FieldStep } from "@core/place";
import type { Slot } from "@core/slot";
import type { Write } from "@core/transfer";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { emptyField, fieldAt, fieldRun } from "../layout/class.js";
import type { Expression } from "../tree/expression.js";
import { Assign } from "../tree/statement.js";
import { elements, filled } from "./array.js";
import { integer, invoke, member, named, typeValue } from "./expression.js";
import { type Frame, heldValue, Open, Result } from "./frame.js";
import { give, onward, stored } from "./operand.js";
import type { Source } from "./source.js";
import { join } from "./text.js";
import { contentType, valueType } from "./typing.js";
import { widen } from "./union.js";
import type { Variables } from "./variable.js";
import { view } from "./view.js";

// In a constructor the fields are written one by one, and nothing begins. Only a class without fields has one byte to write.
function begin(frame: mut<Frame>, source: Source, operation: Begin): void {
    const object = source.object;
    if (object === null || !object.same(operation.result)) {
        frame.link.refuse("an object whose fields are not written together");
        return;
    }
    if (fieldRun(source.program, operation.type).count !== 0) return;
    const self = frame.variable(object);
    const place = member(frame.link.tree, self, emptyField);
    const nothing = integer(frame.link.tree, 0);
    frame.statement(new Assign(place, nothing));
}

// The value of one field of an object that is written with all fields at once. It is an open expression until the object is.
export function fieldValue(frame: mut<Frame>, source: Source, operation: Write): void {
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root)) throw new Error("A constant is no object");
    const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, 0));
    if (!is<FieldStep>(step)) throw new Error("Expected a field");
    const field = fieldAt(source.program, source.slot(root).type, step.position);
    const value = stored(frame, source, operation.value, field.type, field.content);
    const type = contentType(frame.link, field.type, field.content);
    frame.push(new Open(value, type, heldValue, false));
}

// Point(x=a, y=b)
export function complete(frame: mut<Frame>, source: Source, variables: Variables, operation: Complete): void {
    const object = source.slot(operation.object).type;
    const fields = fieldRun(source.program, object);
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        const field = fieldAt(source.program, object, position);
        let value = frame.next();
        if (field.content.owned()) value = onward(frame.link, field.type, value);
        inputs.append(named(frame.link.tree, field.name, value));
    }
    if (fields.count === 0) {
        const nothing = integer(frame.link.tree, 0);
        inputs.append(named(frame.link.tree, emptyField, nothing));
    }
    const type = valueType(frame.link, object);
    const callee = typeValue(frame.link.tree, type);
    const value = invoke(frame.link.tree, callee, inputs);
    give(frame, source, variables, operation.object, new Result(value, false));
}

export function build(frame: mut<Frame>, source: Source, variables: Variables, operation: Build): void {
    if (is<Begin>(operation)) return begin(frame, source, operation);
    // The constructor gives the object at its end.
    if (is<Complete>(operation)) return;
    if (is<Widen>(operation)) return widen(frame, source, variables, operation);
    if (is<InterfaceBuild>(operation)) return view(frame, source, variables, operation);
    if (is<Join>(operation)) {
        const text = join(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(text, false));
    }
    if (is<ArrayBuild>(operation)) {
        const list = elements(frame, source, operation);
        return give(frame, source, variables, operation.result, new Result(list, false));
    }
    if (!is<ArrayFill>(operation)) throw new Error("A body of an instance has a value of a template");
    const array = filled(frame, source, operation);
    give(frame, source, variables, operation.result, new Result(array, false));
}
