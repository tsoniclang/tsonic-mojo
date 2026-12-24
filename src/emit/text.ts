import { IdList } from "@base/id-list";
import type { Join } from "@core/build";
import type { Call } from "@core/call";
import type { OperationId } from "@core/operation";
import type { TypeId } from "@types/type-rows";
import { floating, kindBoolean, kindString, numeric } from "@types/domains";
import { domainFloat32 } from "@names/standard";
import { Id } from "@base/id";
import type { Constant } from "@core/constant";
import { ScalarConstant } from "@core/constant";
import type { Taken } from "@core/place";
import { is, type mut, type uint32 } from "@platform/core";
import { runtimeDigits, runtimeJoin, runtimePiece, runtimeTextof32, runtimeTextof64, runtimeTruth } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { type ExpressionId, invoke, invoke1, reference } from "./expression.js";
import type { Frame } from "./frame.js";
import { typed } from "./number.js";
import { taken } from "./operand.js";
import { runtimeCall } from "./place.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// Null for a text. It is the only constant that does not name its type.
function typeOf(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) return source.slot(value).type;
    const constant = source.program.rows.constants.at(value);
    return is<ScalarConstant>(constant) ? constant.type : null;
}

// The part as `join` takes it: something that knows how long it is and can write itself.
function part(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    const type = typeOf(source, value);
    const kind = type === null ? kindString : source.program.types.kind(type);
    const domain = numeric(kind);
    const given = taken(frame, source, value);
    let input = domain === null ? given : typed(frame.link, domain, given);
    let name = kind.same(kindBoolean) ? runtimeTruth : runtimePiece;
    if (domain !== null && floating(domain)) input = runtimeCall(frame.link, domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64, input);
    else if (domain !== null) name = runtimeDigits;
    const binding = frame.link.runtime(name);
    const callee = reference(frame.link.tree, binding);
    return invoke1(frame.link.tree, callee, input);
}

// join(piece(name), piece(": "), digits(count))
export function join(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    let parts = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.parts, position));
        parts.append(part(frame, source, value));
    }
    const binding = frame.link.runtime(runtimeJoin);
    const callee = reference(frame.link.tree, binding);
    return invoke(frame.link.tree, callee, parts);
}

// The operations of a text: positions, parts, searches, replacements, numbers and back.
export function textCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    frame.link.refuse("an operation of a text");
}
