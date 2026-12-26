import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type ImplicitlyCopyable, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { kindArray, kindCallable, kindError, kindList, kindSlice, kindTask, kindUnknown } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { foreignClass } from "../layout/release.js";
import { nativeCount, typeName } from "../layout/shape.js";
import { loanForm, loanMaybe, loanPointer } from "../layout/loan.js";
import { onlyArm } from "../layout/union.js";
import { concat, decimal } from "../platform/format.js";
import { RuntimeName } from "../runtime/catalog.js";

// An input as the author of a native file writes it. `type` is empty if the type has no form there.
export class ExternalInput implements ImplicitlyCopyable {
    readonly convention: string;
    readonly type: string;

    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;

    constructor(convention: string, type: string, callback: boolean, listOfCallbacks: boolean, projected: boolean) {
        this.projected = projected;
        this.listOfCallbacks = listOfCallbacks;
        this.callback = callback;
        this.convention = convention;
        this.type = type;
    }
}

// A function without a body: its id, where its declaration stands, and the types that a native file has to give it.
export class ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    // Whether the first input is the object of a method.
    readonly method: boolean;
    readonly intrinsic: boolean;
    // Whether an error is expected.
    readonly fails: boolean;
    inputs: List<ExternalInput>;
    readonly result: ExternalInput;

    constructor(program: Program, external: External) {
        const module = program.rows.modules.at(external.module);
        const signature = external.signature;
        this.id = external.rules.id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = program.site(external.origin).start;
        this.name = external.name;
        const device = external.rules.effects.device;
        const role = device === null ? "" : device.role ?? "";
        this.intrinsic = role === "fail" || role === "has";
        this.method = signature.receiver;
        this.fails = external.rules.effects.mayFail;
        this.inputs = createList<ExternalInput>();
        for (let position: uint32 = 0; position < signature.inputs.count; position += 1) {
            const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, position));
            const first: uint32 = signature.receiver ? 1 : 0;
            if (position >= first && rowAt(external.rules.inputs.parameters, position - first).calls.kernel) {
                appendRow(this.inputs, new ExternalInput("imm", "Kernel", true, false, false));
                continue;
            }
            if (device !== null && position >= first && encodedField(program, input.type) !== null) {
                appendRow(this.inputs, new ExternalInput("imm", nativeClass(program, input.type, "DeviceType"), false, false, true));
                continue;
            }
            if (input.content.mutable() && program.types.kind(input.type).same(kindSlice)) {
                const item = signatureType(program, external, program.types.argument(input.type, 0));
                appendRow(this.inputs, new ExternalInput("imm", around("MutSpan", item), false, false, false));
                continue;
            }
            const owned = input.content.owned();
            const convention = owned ? "var" : input.content.mutable() ? "mut" : "imm";
            if (program.types.kind(input.type).same(kindCallable)) {
                const kind = device === null ? "Callback" : "DeviceCallback";
                const available = device !== null || nativeCallback(program, input.type);
                appendRow(this.inputs, new ExternalInput(owned ? "var" : "imm", available ? kind : "", true, false, false));
                continue;
            }
            const callbacks = program.types.kind(input.type).same(kindList) && program.types.kind(program.types.argument(input.type, 0)).same(kindCallable);
            const text = input.content.read() ? readType(program, external, input.type) : signatureType(program, external, input.type);
            appendRow(this.inputs, new ExternalInput(convention, text, false, callbacks, false));
        }
        if (device !== null && device.place) appendRow(this.inputs, new ExternalInput("imm", "UInt32", false, false, false));
        const callback = program.types.kind(signature.result).same(kindCallable);
        const span = program.types.kind(signature.result).same(kindSlice);
        const reference = !span && !signature.content.owned();
        const result = span && signature.content.mutable()
            ? around("MutSpan", signatureType(program, external, program.types.argument(signature.result, 0)))
            : signatureType(program, external, signature.result);
        this.result = new ExternalInput(reference ? "ref" : "", result, callback, false, false);
    }
}

// A host wrapper can expose one encoded field to a native device operation.
export function encodedField(program: Program, type: TypeId): string | null {
    const layout = program.rows.classLayout(type);
    if (layout === null || layout.form.external !== null) return null;
    let found: string | null = null;
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.rows.fields.at(program.rows.pool.at(layout.fields, i));
        const part = program.rows.classLayout(field.type);
        if (part === null || !part.form.encoded) continue;
        if (found !== null) return null;
        found = field.name;
    }
    return found;
}

// A class without bodies.
export class ExternalType implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: uint32;
    readonly name: string;
    // How many type arguments it has.
    readonly parameters: uint32;
    readonly identity: boolean;

    constructor(program: Program, id: string, layout: ClassLayout) {
        const site = program.site(layout.origin);
        const module = program.rows.modules.at(site.module);
        this.id = id;
        this.instance = module.packageInstance;
        this.source = module.name;
        this.start = site.start;
        this.name = layout.name;
        this.parameters = program.types.argumentCount(layout.type);
        this.identity = layout.form.compares;
    }
}

// A native trait cannot refer to a generated type or to the frame of an asynchronous result.
function nativeCallback(program: Program, type: TypeId): boolean {
    const result = program.types.resultType(type);
    if (program.types.kind(result).same(kindTask) || nativeType(program, result) === "") return false;
    for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
        const input = program.types.input(type, position).type;
        if (program.types.kind(input).same(kindTask) || nativeType(program, input) === "") return false;
    }
    return true;
}

// A nullable loan carries the address of the arm, never a copy of its owner.
function readType(program: Program, external: External, type: TypeId): string {
    const arm = onlyArm(program, type);
    if (arm === null || !loanForm(program, type, false).same(loanMaybe)) return signatureType(program, external, type);
    if (!loanForm(program, arm, false).same(loanPointer)) return "";
    const name = signatureType(program, external, arm);
    return name === "" ? "" : concat(concat("Optional[Pointer[", name), ", ImmUnsafeAnyOrigin]]");
}

function around(name: string, inside: string): string { return inside === "" ? "" : concat(concat(concat(name, "["), inside), "]"); }

// A native generic can refer to its own arguments even when their concrete types belong to this program.
// The same symbol at two positions means the very same argument. It is never a name of the generated output.
function argumentName(program: Program, type: TypeId): string {
    const count = nativeCount(program, type);
    if (count !== null) return decimal(count);
    const known = nativeType(program, type);
    return known === "" ? concat("Argument", decimal(type.position)) : known;
}

function signatureType(program: Program, external: External, type: TypeId): string {
    const owner = external.application.owner;
    if (owner !== null) {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            if (type.same(program.types.argument(owner, i))) return argumentName(program, type);
        }
    }
    const actuals = external.application.actuals;
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (type.same(program.rows.pool.at(actuals, i))) return argumentName(program, type);
    }
    const arm = onlyArm(program, type);
    if (arm !== null) return around("Optional", signatureType(program, external, arm));
    const kind = program.types.kind(type);
    if (kind.same(kindList) || kind.same(kindSlice)) {
        const item = signatureType(program, external, program.types.argument(type, 0));
        return around(kind.same(kindList) ? "List" : "Span", item);
    }
    return nativeType(program, type);
}

function nativeClass(program: Program, type: TypeId, name: string): string {
    const count = program.types.argumentCount(type);
    if (count === 0) return name;
    let text = concat(name, "[");
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i !== 0) text = concat(text, ", ");
        text = concat(text, argumentName(program, program.types.argument(type, i)));
    }
    return concat(text, "]");
}

// `List[Optional[Int32]]`, or an empty text for a type that only the output has.
function nativeType(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    const name = typeName(program, type);
    if (name !== null) {
        if (is<RuntimeName>(name)) return kind.same(kindUnknown) || kind.same(kindError) ? name.name : "";
        return name.name;
    }
    const layout = foreignClass(program, type);
    if (layout !== null) return nativeClass(program, type, layout.name);
    const arm = onlyArm(program, type);
    if (arm !== null) return around("Optional", nativeType(program, arm));
    if (kind.same(kindList)) return around("List", nativeType(program, program.types.argument(type, 0)));
    if (kind.same(kindTask)) return around("Pending", nativeType(program, program.types.argument(type, 0)));
    if (kind.same(kindSlice)) return around("Span", nativeType(program, program.types.argument(type, 0)));
    if (!kind.same(kindArray)) return "";
    const inside = nativeType(program, program.types.argument(type, 0));
    const size = program.types.size(program.types.extent(type));
    return inside === "" || size === null ? "" : around("Array", concat(concat(inside, ", "), decimal(size)));
}

export function externalSites(program: Program): List<ExternalSite> {
    let result = createList<ExternalSite>();
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
        appendRow(result, new ExternalSite(program, program.rows.externals.at(new Id<ExternalKey>(position))));
    }
    return move(result);
}

export function externalTypes(program: Program): List<ExternalType> {
    let result = createList<ExternalType>();
    for (let position: uint32 = 0; position < program.rows.classes.count(); position += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(position));
        const id = layout.form.external;
        if (id !== null) appendRow(result, new ExternalType(program, id, layout));
    }
    return move(result);
}
