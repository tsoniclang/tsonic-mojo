import { Id } from "@base/id";
import type { Constant } from "@core/constant";
import type { Field } from "@core/layout";
import { ArmStep, ElementStep, EntryStep, FieldStep, type PlaceId, SharedStep, type Step, TargetStep } from "@core/place";
import type { Slot, SlotId } from "@core/slot";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindGuard, kindShared } from "@types/domains";
import { ownedPassing, type PassingMode, readPassing, type TypeId } from "@types/type-rows";
import { fieldAt } from "../layout/class.js";
import { homeKept, homeStatic } from "../layout/constant.js";
import { type LoanForm, loanForm, loanMaybe, loanPointer, loanUnion, loanValue, loanView, loanWide } from "../layout/loan.js";
import { absence, armTag, onlyArm } from "../layout/union.js";
import { runtimeLendmaybe, runtimeLendmaybebox, runtimeLoanarm, runtimeLoanwide, runtimeReadview, runtimeSharedvalue,
    runtimeUnionarm } from "../runtime/catalog.js";
import type { Binding } from "../tree/binding.js";
import { Choice } from "../tree/expression.js";
import { intrinsicInt } from "../tree/intrinsic.js";
import { absent } from "../tree/literal.js";
import { operatorEqual } from "../tree/operator.js";
import { applied, runtimeCall } from "./apply.js";
import { constantValue, inMemory } from "./constant.js";
import { binary, type ExpressionId, integer, invoke1, load, member, method0, method1, method2, reference } from "./expression.js";
import { behind, type Frame, heldChange, heldRead, heldValue, holding, literal } from "./frame.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";
import { armType, loanType } from "./typing.js";

// A place after some of its steps: the expression, the type of what is there, and whether that is a value or a loan. A loan that
// is a pointer is the place behind it.
export class Spot implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(value: ExpressionId, type: TypeId, content: PassingMode) {
        this.value = value;
        this.type = type;
        this.content = content;
    }
}

// What is in a slot.
export function slotSpot(frame: mut<Frame>, source: Source, slot: SlotId): Spot {
    const row = source.slot(slot);
    if (source.nested(slot)) return new Spot(frame.next(), row.type, row.content);
    const named = source.named(slot);
    if (named === null) return new Spot(frame.variable(slot), row.type, row.content);
    const place = placeSpot(frame, source, named);
    return new Spot(lentSpot(frame.link, place, row.content), row.type, row.content);
}

export function slotValue(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId { return slotSpot(frame, source, slot).value; }

export function placeSpot(frame: mut<Frame>, source: Source, id: PlaceId): Spot {
    return placeUntil(frame, source, id, source.place(id).steps.count);
}

// The place after this many of its steps.
export function placeUntil(frame: mut<Frame>, source: Source, id: PlaceId, count: uint32): Spot {
    const place = source.place(id);
    const root = place.root;
    let spot = is<Id<Slot>>(root) ? slotSpot(frame, source, root) : constantSpot(frame, source, id);
    for (let position: uint32 = 0; position < count; position += 1) {
        const step = source.code.body.rows.steps.at(source.code.body.rows.pool.at(place.steps, position));
        spot = after(frame, source, spot, step);
    }
    return spot;
}

export function placeValue(frame: mut<Frame>, source: Source, id: PlaceId): ExpressionId { return placeSpot(frame, source, id).value; }

// `loop.keep(3, names)[]`, where the function `names` makes the constant. The number of a constant is its position in the program.
function kept(frame: mut<Frame>, maker: Id<Binding>, position: uint32): ExpressionId {
    const loop = frame.loop;
    if (loop === null) throw new Error("A function without the loop reads a constant that the loop keeps");
    const number = integer(frame.link.tree, position);
    const make = reference(frame.link.tree, maker);
    const pointer = method2(frame.link.tree, loop, "keep", number, make);
    return load(frame.link.tree, pointer, false);
}

function constantSpot(frame: mut<Frame>, source: Source, id: PlaceId): Spot {
    const root = source.place(id).root;
    if (is<Id<Slot>>(root)) throw new Error("A slot is no constant");
    const row = source.program.rows.moduleConstants.at(root);
    const home = frame.link.layout.bits.home(source.program, row.value);
    const binding = frame.link.constant(root);
    if (home.same(homeKept)) return new Spot(kept(frame, binding, root.position), row.type, ownedPassing);
    const value = home.same(homeStatic) ? inMemory(frame.link, binding) : reference(frame.link.tree, binding);
    return new Spot(value, row.type, ownedPassing);
}

function after(frame: mut<Frame>, source: Source, spot: Spot, step: Step): Spot {
    // Behind a loan for change is the owner itself.
    if (is<TargetStep>(step)) return new Spot(spot.value, step.type, spot.content.mutable() ? ownedPassing : spot.content);
    if (is<FieldStep>(step)) return field(frame.link, source, spot, step.position);
    if (is<ArmStep>(step)) return arm(frame.link, spot, step.type);
    if (is<ElementStep>(step)) return new Spot(element(frame, source, spot, step), step.type, ownedPassing);
    if (is<EntryStep>(step)) {
        const entry = slotValue(frame, source, step.entry);
        return new Spot(method1(frame.link.tree, spot.value, step.key ? "keyat" : "valueat", entry), step.type, ownedPassing);
    }
    if (is<SharedStep>(step)) return common(frame, source, spot, step);
    return payload(frame.link, source, spot, step.type);
}

export function field(link: mut<Link>, source: Source, spot: Spot, position: uint32): Spot {
    const row: Field = fieldAt(source.program, spot.type, position);
    const value = member(link.tree, spot.value, row.name);
    if (row.content.owned()) return new Spot(value, row.type, ownedPassing);
    const change = row.content.mutable();
    const whole = loanForm(source.program, row.type, change).whole;
    return new Spot(whole ? value : load(link.tree, value, change), row.type, row.content);
}

// The index of an element: `Int(i)` for a list and a slice.
function element(frame: mut<Frame>, source: Source, spot: Spot, step: ElementStep): ExpressionId {
    const index = step.index;
    let place = is<Id<Constant>>(index) ? constantValue(frame.link, source.program, index) : slotValue(frame, source, index);
    if (!source.program.types.kind(spot.type).same(kindArray) && !literal(frame.link.tree, place)) {
        const type = frame.link.tree.expressions.add(intrinsicInt);
        place = invoke1(frame.link.tree, type, place);
    }
    return method1(frame.link.tree, spot.value, "unsafe_get", place);
}

// The arm of a stored union, or the loan of it in the loan of a union.
function arm(link: mut<Link>, spot: Spot, type: TypeId): Spot {
    if (absence(link.program, type)) return new Spot(link.tree.expressions.add(absent), type, ownedPassing);
    const only = onlyArm(link.program, spot.type) !== null;
    const form = loanForm(link.program, spot.type, spot.content.mutable());
    const stored = spot.content.owned() || !form.whole || form.same(loanValue);
    if (stored) {
        let place = spot.value;
        if (only) place = method0(link.tree, place, "unsafe_value");
        else {
            const inside = armType(link, type);
            const words = member(link.tree, place, "words");
            place = applied(link, runtimeUnionarm, inside, words);
        }
        return new Spot(link.layout.boxes.has(type) ? method0(link.tree, place, "at") : place, type, ownedPassing);
    }
    const pointer = !loanForm(link.program, type, false).whole;
    let value = spot.value;
    if (only) value = method0(link.tree, value, "unsafe_value");
    else {
        const inside = loanType(link, type, false);
        value = applied(link, form.same(loanWide) ? runtimeLoanwide : runtimeLoanarm, inside, value);
    }
    return new Spot(pointer ? load(link.tree, value, false) : value, type, readPassing);
}

function payload(link: mut<Link>, source: Source, spot: Spot, type: TypeId): Spot {
    const kind = source.program.types.kind(spot.type);
    if (kind.same(kindShared)) {
        const pointer = runtimeCall(link, runtimeSharedvalue, spot.value);
        return new Spot(load(link.tree, pointer, false), type, ownedPassing);
    }
    if (kind.same(kindGuard)) return new Spot(method0(link.tree, spot.value, "at"), type, ownedPassing);
    return new Spot(link.refuse("the value in this resource"), type, ownedPassing);
}

// The field that every member has: one branch on the tag. The place is the one behind a pointer to it.
function common(frame: mut<Frame>, source: Source, spot: Spot, step: SharedStep): Spot {
    let result: ExpressionId | null = null;
    let content = ownedPassing;
    let held = heldValue;
    const tag = member(frame.link.tree, spot.value, "tag");
    for (let position: uint32 = 0; position < step.fields.count; position += 1) {
        const row = source.code.body.rows.members.at(source.code.body.rows.pool.at(step.fields, position));
        const at = row.position;
        if (at === null) throw new Error("A field that only an instance knows");
        const inside = arm(frame.link, spot, row.member);
        const place = field(frame.link, source, inside, at);
        content = place.content;
        if (content.owned()) held = spot.content.owned() ? heldChange : heldRead;
        else if (!loanForm(source.program, place.type, content.mutable()).whole) held = content.mutable() ? heldChange : heldRead;
        const pointer = holding(frame.link, place.value, held);
        if (result === null) result = pointer;
        else {
            const number = integer(frame.link.tree, armTag(source.program, row.member));
            const test = binary(frame.link.tree, operatorEqual, tag, number);
            result = frame.link.tree.expressions.add(new Choice(test, pointer, result));
        }
    }
    if (result === null) throw new Error("A union without members");
    return new Spot(behind(frame.link.tree, result, held), step.type, content);
}

// The loan of what is in a place.
export function lentSpot(link: mut<Link>, spot: Spot, access: PassingMode): ExpressionId {
    const form = loanForm(link.program, spot.type, access.mutable());
    if (!spot.content.owned() && !spot.content.mutable()) return spot.value;
    if (form.same(loanView)) return access.mutable() ? spot.value : runtimeCall(link, runtimeReadview, spot.value);
    return lent(link, spot.type, form, spot.value);
}

function lent(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    if (form.same(loanMaybe)) {
        const arm = onlyArm(link.program, type);
        if (arm === null || !loanForm(link.program, arm, false).same(loanPointer)) return link.refuse("a loan of this value that can be missing");
        const boxed = link.layout.boxes.has(arm);
        return runtimeCall(link, boxed ? runtimeLendmaybebox : runtimeLendmaybe, value);
    }
    if (form.same(loanUnion) || form.same(loanWide)) return method0(link.tree, value, "lent");
    return value;
}
