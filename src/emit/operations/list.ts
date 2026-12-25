import { IdList } from "@base/identity/list";
import { BuiltInTarget, type Call } from "@core/operations/call";
import type { Bound } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindList, kindMap, kindSet, kindSlice } from "@types/domains/domains";
import { builtAdd, builtAppend, builtAppendOwned, builtClear, builtCount, builtExchange, type BuiltIn, builtInsert, builtPart,
    builtPartToChange, builtPop, builtRemove, builtReserve, builtResize } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { runtimeAppendarray, runtimeAppendcopied, runtimeAppendlist, runtimeCheckindex, runtimeClearentries, runtimeClearmap,
    runtimeClearplanned, runtimeExchangeat, runtimeExchangeplace, type RuntimeName, runtimePartfrom, runtimePartof, runtimePoplast,
    runtimeRemoveat, runtimeResizecut, runtimeResizelist, runtimeResizeplanned, runtimeViewarray, runtimeViewlist } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { type Intrinsic, intrinsicInt, intrinsicLen, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorNotEqual } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { planned, released } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke0, invoke1, method0, method1, method2, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { finish, input, inputType, operand, plainCall } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

function plainInvoke(link: mut<Link>, name: Intrinsic, value: ExpressionId): ExpressionId {
    const callee = link.tree.expressions.add(name);
    return invoke1(link.tree, callee, value);
}

// UInt32(len(xs))
export function counted(link: mut<Link>, value: ExpressionId): ExpressionId {
    const length = plainInvoke(link, intrinsicLen, value);
    return plainInvoke(link, intrinsicUInt32, length);
}

// All elements as a slice, with the access that the place has.
export function viewed(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const kind = link.program.types.kind(type);
    if (kind.same(kindSlice)) return value;
    if (kind.same(kindArray)) return runtimeCall(link, runtimeViewarray, value);
    if (!kind.same(kindList)) throw new Error("Expected an array, a list or a slice");
    return runtimeCall(link, runtimeViewlist, value);
}

// Int(n) of the input at this position.
function size(frame: mut<Frame>, source: Source, operation: Call, position: uint32): ExpressionId {
    const value = input(frame, source, operation, position);
    return plainInvoke(frame.link, intrinsicInt, value);
}

// Whether it is a map or a set.
function table(source: Source, type: TypeId): boolean { return source.program.types.kind(type).same(kindMap) || source.program.types.kind(type).same(kindSet); }

// UInt32(len(xs)), or m.count() for a map.
function count(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const keyed = table(source, inputType(source, operation, 0));
    const value = input(frame, source, operation, 0);
    if (keyed) return method0(frame.link.tree, value, "count");
    return counted(frame.link, value);
}

// `poplast(xs)`. The test is written if the result is no `Optional` of the element.
function pop(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const element = source.program.types.argument(inputType(source, operation, 0), 0);
    const place = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for pop");
    const to = source.slot(result).type;
    const only = onlyArm(source.program, to);
    if (only !== null && only.same(element) && !frame.link.layout.boxes.has(element)) return runtimeCall(frame.link, runtimePoplast, place);
    const length = plainInvoke(frame.link, intrinsicLen, place);
    const zero = integer(frame.link.tree, 0);
    const there = binary(frame.link.tree, operatorNotEqual, length, zero);
    const last = method0(frame.link.tree, place, "pop");
    return maybeValue(frame, element, to, there, last);
}

// `xs.clear()`. Elements with a planned release end one by one, and those that come back to their type by steps.
function clear(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const keyed = table(source, type);
    const element = source.program.types.argument(type, source.program.types.kind(type).same(kindMap) ? 1 : 0);
    const place = input(frame, source, operation, 0);
    if (!frame.link.layout.releasing.has(element)) return keyed ? runtimeCall(frame.link, runtimeClearentries, place) : method0(frame.link.tree, place, "clear");
    if (planned(frame.link, element)) return runtimeCall(frame.link, keyed ? runtimeClearmap : runtimeClearplanned, place);
    const form = valueType(frame.link, type);
    const callee = typeValue(frame.link.tree, form);
    const empty = invoke0(frame.link.tree, callee);
    const old = runtimeCall2(frame.link, runtimeExchangeplace, place, empty);
    return released(frame.link, type, old, frame.loop);
}

function resize(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const element = source.program.types.argument(type, 0);
    const plain = !frame.link.layout.releasing.has(element);
    if (plain || planned(frame.link, element)) return called(frame, source, operation, plain ? runtimeResizelist : runtimeResizeplanned);
    const rest = called(frame, source, operation, runtimeResizecut);
    return released(frame.link, type, rest, frame.loop);
}

// The runtime function with the inputs in their order.
function called(frame: mut<Frame>, source: Source, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    return runtimeCalls(frame.link, name, inputs);
}

// The same with the first input as a slice. The place in the source comes last if the function can fail.
function viewCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    const type = inputType(source, operation, 0);
    const place = input(frame, source, operation, 0);
    inputs.append(viewed(frame.link, type, place));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    inputs.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
    return runtimeCalls(frame.link, name, inputs);
}

// `partof(view, start, end, place)`, `partfrom(view, start, place)`, or all elements.
function part(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    if (operation.inputs.count > 1) return viewCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimePartfrom : runtimePartof);
    const place = input(frame, source, operation, 0);
    return viewed(frame.link, type, place);
}

// The elements of the last input go behind the others: copies of a slice, or the elements of an owner.
function append(frame: mut<Frame>, source: Source, operation: Call, owned: boolean): ExpressionId {
    const type = inputType(source, operation, 2);
    if (owned) return called(frame, source, operation, source.program.types.kind(type).same(kindArray) ? runtimeAppendarray : runtimeAppendlist);
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < 2; position += 1) inputs.append(input(frame, source, operation, position));
    const other = input(frame, source, operation, 2);
    inputs.append(viewed(frame.link, type, other));
    return runtimeCalls(frame.link, runtimeAppendcopied, inputs);
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    if (built.same(builtCount)) return count(frame, source, operation);
    if (built.same(builtPop)) return pop(frame, source, operation);
    if (built.same(builtRemove)) return plainCall(frame, source, id, operation, runtimeRemoveat);
    if (built.same(builtExchange)) return viewCall(frame, source, id, operation, runtimeExchangeat);
    if (built.same(builtClear)) return clear(frame, source, operation);
    if (built.same(builtResize)) return resize(frame, source, operation);
    if (built.same(builtPart) || built.same(builtPartToChange)) return part(frame, source, id, operation);
    if (built.same(builtAppend) || built.same(builtAppendOwned)) return append(frame, source, operation, built.same(builtAppendOwned));
    const list = input(frame, source, operation, 0);
    if (built.same(builtReserve)) {
        const room = table(source, inputType(source, operation, 0)) ? input(frame, source, operation, 1) : size(frame, source, operation, 1);
        return method1(frame.link.tree, list, "reserve", room);
    }
    if (built.same(builtInsert)) {
        const at = size(frame, source, operation, 1);
        const value = input(frame, source, operation, 2);
        return method2(frame.link.tree, list, "insert", at, value);
    }
    if (!built.same(builtAdd)) throw new Error("An operation that does not belong here");
    return addItem(frame, source, operation, list);
}

// A full spread into the original list has no remaining single elements to reserve for.
export function extendList(frame: mut<Frame>, source: Source, operation: Call, list: ExpressionId): ExpressionId {
    const target = operation.target;
    if (is<BuiltInTarget>(target) && target.operation.same(builtAppend)) {
        const other = input(frame, source, operation, 2);
        const view = viewed(frame.link, inputType(source, operation, 2), other);
        return method1(frame.link.tree, list, "extend", view);
    }
    return addItem(frame, source, operation, list);
}

function addItem(frame: mut<Frame>, source: Source, operation: Call, list: ExpressionId): ExpressionId {
    const value = input(frame, source, operation, 1);
    return method1(frame.link.tree, list, "append", value);
}

// An operation of an array, a list or a slice.
export function listCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, value);
}

// checkindex(i, UInt32(len(xs)), place), before the element is used.
export function bound(frame: mut<Frame>, source: Source, id: OperationId, operation: Bound): void {
    const index = operand(frame, source, operation.index);
    const length = operand(frame, source, operation.length);
    if (!operation.fails) return;
    let inputs = new IdList<Expression>();
    inputs.append(index);
    inputs.append(length);
    inputs.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
    const check = runtimeCalls(frame.link, runtimeCheckindex, inputs);
    frame.statement(new Evaluate(check, true));
}
