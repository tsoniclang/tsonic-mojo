// Structure only: `joinList`, `parse` and `units` are stubs, and some functions of `runtime/text`, `number_text` and `unicode` have no body.
// Owns: texts from parts, the operations on texts and positions, the comparison of positions.
// Not here: how they work (`runtime/text`, `position`, `number_text`), `==` and `<` of two texts (`emit/compute`).
// Design: LLD 02 section 7. Follow src/emit/text.ts of tsonic-js. Different in Mojo: a text is UTF-8, and a position is a byte offset with
// its text, so most operations are one call of the runtime.
// Steps: 1. the missing bodies in the runtime; 2. the three stubs; 3. `replaceAll` of a text, which the shared compiler gives as `swap`.
// Proved by: text/*, numbers/text*, classes/class-constants:text.
import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { Join } from "@core/build";
import { BuiltInTarget, type Call } from "@core/call";
import { type Constant, ScalarConstant } from "@core/constant";
import type { OperationId } from "@core/operation";
import type { Taken } from "@core/place";
import { domainFloat32 } from "@names/standard";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { floating, kindBoolean, kindString, numeric } from "@types/domains";
import { builtAfter, builtAt16, builtByteCount, builtCharacterCount, builtCode, builtCodeAt, builtCompare, builtContains, builtEnd,
    builtEndsWith, builtFind, builtFindLast, builtFromBytes, builtFromCode, type BuiltIn, builtIsEmpty, builtJoin, builtLower, builtNext,
    builtOffset16, builtParse, builtPrevious, builtSlice, builtSplit, builtStart, builtStartsWith, builtToBytes, builtTrim, builtUnits,
    builtUpper, builtWidth } from "@types/operations";
import type { TypeId } from "@types/type-rows";
import { runtimeAfterpart, runtimeCharacterat, runtimeCharacterwidth, runtimeCodeatplace, runtimeComparetexts, runtimeContainstext,
    runtimeCountbytes, runtimeCountcharacters, runtimeDigits, runtimeEndstext, runtimeFindlastplace, runtimeFindplace,
    runtimeFindplacefrom, runtimeJoin, runtimeLowertext, type RuntimeName, runtimeNextplace, runtimeOffset16, runtimePiece,
    runtimePlace16, runtimePreviousplace, runtimeSlicefrom, runtimeSliceto, runtimeSplittext, runtimeStartstext, runtimeTextbytes,
    runtimeTextend, runtimeTextfrombytes, runtimeTextfromcode, runtimeTextof32, runtimeTextof64, runtimeTextstart, runtimeTrimtext,
    runtimeTruth, runtimeUppertext } from "../runtime/catalog.js";
import type { Expression } from "../tree/expression.js";
import { operatorEqual } from "../tree/operator.js";
import { binary, type ExpressionId, integer, invoke, invoke1, reference } from "./expression.js";
import type { Frame } from "./frame.js";
import { typed } from "./number.js";
import { finish, input, plainCall, taken } from "./operand.js";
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
    let shown = domain === null ? given : typed(frame.link, domain, given);
    let name = kind.same(kindBoolean) ? runtimeTruth : runtimePiece;
    if (domain !== null && floating(domain)) shown = runtimeCall(frame.link, domain.same(domainFloat32) ? runtimeTextof32 : runtimeTextof64, shown);
    else if (domain !== null) name = runtimeDigits;
    const binding = frame.link.runtime(name);
    const callee = reference(frame.link.tree, binding);
    return invoke1(frame.link.tree, callee, shown);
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

// countbytes(text) == 0
function isEmpty(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const text = input(frame, source, operation, 0);
    const count = runtimeCall(frame.link, runtimeCountbytes, text);
    const none = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorEqual, count, none);
}

// `jointexts(view, between)`, where the list is a `Span` of its texts.
function joinList(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("text.joinList");
}

// `parsenumber[T](text)`, with the number type of the result.
function parse(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("text.parse");
}

// The bytes of the text as a slice: `text.as_bytes()` without a copy.
function units(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    return frame.link.refuse("text.units");
}

// The operations that are one call of the runtime with the same inputs. The second function says which of them can fail.
function runtimeOf(operation: BuiltIn): RuntimeName | null {
    if (operation.same(builtByteCount)) return runtimeCountbytes;
    if (operation.same(builtCharacterCount)) return runtimeCountcharacters;
    if (operation.same(builtCompare)) return runtimeComparetexts;
    if (operation.same(builtContains)) return runtimeContainstext;
    if (operation.same(builtStartsWith)) return runtimeStartstext;
    if (operation.same(builtEndsWith)) return runtimeEndstext;
    if (operation.same(builtSplit)) return runtimeSplittext;
    if (operation.same(builtTrim)) return runtimeTrimtext;
    if (operation.same(builtUpper)) return runtimeUppertext;
    if (operation.same(builtLower)) return runtimeLowertext;
    if (operation.same(builtToBytes)) return runtimeTextbytes;
    if (operation.same(builtStart)) return runtimeTextstart;
    if (operation.same(builtEnd)) return runtimeTextend;
    if (operation.same(builtFindLast)) return runtimeFindlastplace;
    if (operation.same(builtOffset16)) return runtimeOffset16;
    if (operation.same(builtAt16)) return runtimePlace16;
    if (operation.same(builtAfter)) return runtimeAfterpart;
    if (operation.same(builtNext)) return runtimeNextplace;
    if (operation.same(builtPrevious)) return runtimePreviousplace;
    if (operation.same(builtCode)) return runtimeCodeatplace;
    if (operation.same(builtFromCode)) return runtimeTextfromcode;
    if (operation.same(builtFromBytes)) return runtimeTextfrombytes;
    if (operation.same(builtCodeAt)) return runtimeCharacterat;
    return operation.same(builtWidth) ? runtimeCharacterwidth : null;
}

function placed(operation: BuiltIn): boolean {
    return operation.same(builtSplit) || operation.same(builtOffset16);
}

function valueOf(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    const name = runtimeOf(built);
    if (name !== null) return plainCall(frame, source, id, operation, name, placed(built));
    if (built.same(builtIsEmpty)) return isEmpty(frame, source, operation);
    // With a position where the search begins, and with one or two ends of the part.
    if (built.same(builtFind)) return plainCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimeFindplace : runtimeFindplacefrom, operation.inputs.count !== 2);
    if (built.same(builtSlice)) return plainCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimeSlicefrom : runtimeSliceto, true);
    if (built.same(builtJoin)) return joinList(frame, source, id, operation);
    if (built.same(builtParse)) return parse(frame, source, id, operation);
    if (built.same(builtUnits)) return units(frame, source, id, operation);
    throw new Error("An operation that does not belong here");
}

// The operations of a text: positions, parts, searches, replacements, numbers and back.
export function textCall(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Call): void {
    const target = operation.target;
    if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of the language");
    const value = valueOf(frame, source, id, operation, target.operation);
    finish(frame, source, variables, id, operation, value);
}
