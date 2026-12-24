import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { type Kind, kindArray, kindAsyncSequence, kindAtomic, kindCallable, kindGuard, kindInterface, kindList, kindMap, kindMutex, kindSequence,
    kindSet, kindShared, kindSlice, kindTask, kindVoid, kindWeak } from "@types/domains";
import type { PassingMode, TypeId } from "@types/type-rows";
import { ownStruct } from "../layout/class.js";
import { foreign } from "../layout/release.js";
import { loanForm, loanFunction, loanInterface, loanMaybe, loanUnion, loanValue, loanView, loanWide } from "../layout/loan.js";
import { typeName } from "../layout/shape.js";
import { onlyArm } from "../layout/union.js";
import { RuntimeName, runtimeAsyncSequence, runtimeBox, runtimeFailure, runtimeFunction, runtimeFunctionLoan, runtimeGuard, runtimeHead, runtimeLoop,
    runtimeMutex, runtimeOrderedMap, runtimePresent, runtimeSequence, runtimeShared, runtimeSpace, runtimeUnionLoan, runtimeView, runtimeViewLoan, runtimeWeak, runtimeWhich,
    runtimeWideLoan } from "../runtime/catalog.js";
import { intrinsicArray, intrinsicChange, intrinsicList, intrinsicNoneType, intrinsicOptional, intrinsicPointer, intrinsicRead,
    intrinsicSpan } from "../tree/intrinsic.js";
import { type Convention, conventionChange, conventionOwn, conventionPlace, conventionRead, CountName, originChange, originRead, Outcome, Signature, SignatureInput, TruthName, Type, type TypeName } from "../tree/type.js";
import type { Link } from "./link.js";

// The forms of a type of the program: what `Link` knows them by.
const formValue: uint32 = 0;
const formRead: uint32 = 1;
const formChange: uint32 = 2;

export function typeOf1(link: mut<Link>, name: TypeName, first: Id<Type>): Id<Type> {
    let inputs = new IdList<Type>();
    inputs.append(first);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

export function typeOf2(link: mut<Link>, name: TypeName, first: Id<Type>, second: Id<Type>): Id<Type> {
    let inputs = new IdList<Type>();
    inputs.append(first);
    inputs.append(second);
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(name, run));
}

function runtime1(link: mut<Link>, name: RuntimeName, first: Id<Type>): Id<Type> {
    const binding = link.runtime(name);
    return typeOf1(link, binding, first);
}

function runtime2(link: mut<Link>, name: RuntimeName, first: Id<Type>, second: Id<Type>): Id<Type> {
    const binding = link.runtime(name);
    return typeOf2(link, binding, first, second);
}

// The type of a variable that is empty on some ways.
export function spaceType(link: mut<Link>, inside: Id<Type>): Id<Type> { return runtime1(link, runtimeSpace, inside); }

// The origin of a loan: the wildcard, and in a struct its parameter.
export function origin(link: mut<Link>, change: boolean): Id<Type> {
    if (link.inside) return link.plain(change ? originChange : originRead);
    return link.plain(change ? intrinsicChange : intrinsicRead);
}

export function pointerTo(link: mut<Link>, target: Id<Type>, change: boolean): Id<Type> {
    const from = origin(link, change);
    return typeOf2(link, intrinsicPointer, target, from);
}

// Whether the struct has a parameter for loans for reading, or for change.
export function readsLoans(link: Link, type: TypeId): boolean {
    return link.layout.contents.reads(type) || link.layout.contents.functions(type) || link.layout.contents.interfaces(type);
}

export function changesLoans(link: Link, type: TypeId): boolean { return link.layout.contents.changes(type); }

function structType(link: mut<Link>, type: TypeId): Id<Type> {
    const binding = link.struct(type);
    let inputs = new IdList<Type>();
    if (readsLoans(link, type)) {
        const reads = origin(link, false);
        inputs.append(reads);
    }
    if (changesLoans(link, type)) {
        const changes = origin(link, true);
        inputs.append(changes);
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// The type of a value of the program where it is stored.
export function valueType(link: mut<Link>, type: TypeId): Id<Type> {
    const known = link.knownType(type, formValue);
    if (known !== null) return known;
    const result = made(link, type);
    link.setType(type, formValue, result);
    return result;
}

// The type of an arm where a union stores it.
export function armType(link: mut<Link>, arm: TypeId): Id<Type> {
    const inside = valueType(link, arm);
    return link.layout.boxes.has(arm) ? runtime1(link, runtimeBox, inside) : inside;
}

function made(link: mut<Link>, type: TypeId): Id<Type> {
    const name = typeName(link.program, type);
    if (name !== null) return is<RuntimeName>(name) ? link.runtimeType(name) : link.plain(name);
    const arm = onlyArm(link.program, type);
    if (arm !== null) {
        const inside = armType(link, arm);
        return typeOf1(link, intrinsicOptional, inside);
    }
    if (ownStruct(link.program, type)) return structType(link, type);
    if (foreign(link.program, type)) {
        link.refuse("a type of a library");
        return link.plain(intrinsicNoneType);
    }
    const kind = link.program.types.kind(type);
    return container(link, type, kind);
}

function container(link: mut<Link>, type: TypeId, kind: Kind): Id<Type> {
    if (kind.same(kindSlice)) return loanType(link, type, false);
    if (kind.same(kindCallable)) {
        const code = functionType(link, type);
        const from = origin(link, false);
        return runtime2(link, runtimeFunction, code, from);
    }
    if (kind.same(kindInterface)) return tableType(link, type, runtimeView);
    if (kind.same(kindTask)) {
        link.refuse("a task");
        return link.plain(intrinsicNoneType);
    }
    if (kind.same(kindArray)) return arrayType(link, type);
    const first = link.program.types.argument(type, 0);
    const inside = valueType(link, first);
    if (kind.same(kindList)) return typeOf1(link, intrinsicList, inside);
    if (kind.same(kindMap)) {
        const second = link.program.types.argument(type, 1);
        const value = valueType(link, second);
        return runtime2(link, runtimeOrderedMap, inside, value);
    }
    if (kind.same(kindSet)) {
        const value = link.runtimeType(runtimePresent);
        return runtime2(link, runtimeOrderedMap, inside, value);
    }
    return resource(link, first, kind, inside);
}

function arrayType(link: mut<Link>, type: TypeId): Id<Type> {
    const element = link.program.types.argument(type, 0);
    const inside = valueType(link, element);
    const size = link.program.types.size(link.program.types.extent(type));
    if (size === null) throw new Error("An array without a number of elements");
    const count = link.plain(new CountName(size));
    return typeOf2(link, intrinsicArray, inside, count);
}

function resource(link: mut<Link>, payload: TypeId, kind: Kind, inside: Id<Type>): Id<Type> {
    if (kind.same(kindShared) || kind.same(kindWeak)) {
        const crosses = link.layout.threads.atomic(payload);
        const atomic = link.plain(new TruthName(crosses));
        return runtime2(link, kind.same(kindShared) ? runtimeShared : runtimeWeak, inside, atomic);
    }
    if (kind.same(kindAtomic)) {
        const atomic = link.library("std.atomic", "Atomic");
        return typeOf1(link, atomic, inside);
    }
    if (kind.same(kindMutex)) return runtime1(link, runtimeMutex, inside);
    if (kind.same(kindGuard)) {
        const from = origin(link, false);
        return runtime2(link, runtimeGuard, inside, from);
    }
    if (kind.same(kindSequence)) return runtime1(link, runtimeSequence, inside);
    if (kind.same(kindAsyncSequence)) return runtime1(link, runtimeAsyncSequence, inside);
    throw new Error("A type without a form in Mojo");
}

// An interface value or a loan of one. The table is a struct of its own for each interface.
function tableType(link: mut<Link>, type: TypeId, name: RuntimeName): Id<Type> {
    const binding = link.struct(type);
    const table = link.plain(binding);
    const from = origin(link, false);
    return runtime2(link, name, table, from);
}

// The type of a loan everywhere except in an input.
export function loanType(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    const known = link.knownType(type, change ? formChange : formRead);
    if (known !== null) return known;
    const result = lent(link, type, change);
    link.setType(type, change ? formChange : formRead, result);
    return result;
}

function lent(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    const form = loanForm(link.program, type, change);
    if (form.same(loanValue)) return valueType(link, type);
    if (form.same(loanFunction)) {
        const code = functionType(link, type);
        const from = origin(link, false);
        return runtime2(link, runtimeFunctionLoan, code, from);
    }
    if (form.same(loanInterface)) return tableType(link, type, runtimeViewLoan);
    const from = origin(link, change);
    if (form.same(loanView)) {
        const item = link.program.types.argument(type, 0);
        const element = valueType(link, item);
        return typeOf2(link, intrinsicSpan, element, from);
    }
    const arm = onlyArm(link.program, type);
    if (form.same(loanMaybe) && arm !== null) {
        const inside = loanType(link, arm, false);
        return typeOf1(link, intrinsicOptional, inside);
    }
    if (form.same(loanUnion)) return runtime1(link, runtimeUnionLoan, from);
    if (form.same(loanWide)) return runtime1(link, runtimeWideLoan, from);
    const target = valueType(link, type);
    return typeOf2(link, intrinsicPointer, target, from);
}

// The type of what is in a slot, a field, a capture or a result.
export function contentType(link: mut<Link>, type: TypeId, content: PassingMode): Id<Type> {
    return content.owned() ? valueType(link, type) : loanType(link, type, content.mutable());
}

// How an input is passed.
export function inputForm(link: mut<Link>, type: TypeId, content: PassingMode): SignatureInput {
    if (content.owned()) return new SignatureInput(conventionOwn, valueType(link, type));
    const change = content.mutable();
    if (loanForm(link.program, type, change).whole) return new SignatureInput(conventionRead, loanType(link, type, change));
    let convention: Convention = change ? conventionChange : conventionRead;
    if (!change && link.layout.loans.keeps(type)) convention = conventionPlace;
    return new SignatureInput(convention, valueType(link, type));
}

function appendInput(link: mut<Link>, inputs: mut<IdList<SignatureInput>>, input: SignatureInput): void {
    inputs.append(link.tree.signatures.add(input));
}

export function loopInput(link: mut<Link>): SignatureInput { return new SignatureInput(conventionChange, link.runtimeType(runtimeLoop)); }

// The type of the address of the code behind a function value: the environment, the loop, the inputs. It can always fail.
export function functionType(link: mut<Link>, type: TypeId): Id<Type> {
    const head = link.runtimeType(runtimeHead);
    let inputs = new IdList<SignatureInput>();
    const all = link.inside;
    // The code has the wildcards, wherever the value is.
    link.inside = false;
    const from = link.plain(intrinsicRead);
    const object = typeOf2(link, intrinsicPointer, head, from);
    appendInput(link, inputs, new SignatureInput(conventionRead, object));
    const loop = loopInput(link);
    appendInput(link, inputs, loop);
    for (let position: uint32 = 0; position < link.program.types.parameterCount(type); position += 1) {
        const input = link.program.types.input(type, position);
        const form = inputForm(link, input.type, input.access);
        appendInput(link, inputs, form);
    }
    const access = link.program.types.resultBinding(type).access;
    const given = link.program.types.resultType(type);
    const owned = access.value();
    const change = access.mutable();
    const result = resultType(link, given, owned, change);
    const error = link.runtimeType(runtimeFailure);
    link.inside = all;
    const run = link.tree.signatures.run(inputs);
    return link.plain(new Signature(run, new Outcome(result, error)));
}

// Null for a function that gives nothing.
export function resultType(link: mut<Link>, type: TypeId, owned: boolean, change: boolean): Id<Type> | null {
    if (link.program.types.kind(type).same(kindVoid)) return null;
    return owned ? valueType(link, type) : loanType(link, type, change);
}

// The input that names one of several constructors.
export function whichType(link: mut<Link>, number: uint32): Id<Type> {
    const count = link.plain(new CountName(number));
    return runtime1(link, runtimeWhich, count);
}
