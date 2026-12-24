import type { InstanceId, ModuleConstantId } from "@core/key";
import { TextConstant } from "@core/constant";
import type { Verified } from "@core/verified";
import type { Program } from "@program/program";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import type { ModuleId } from "@source/project";
import type { RuntimeFiles } from "../runtime/files.js";
import type { MojoDiagnostic } from "../selection/diagnostic.js";
import type { OutputModule } from "../selection/modules.js";
import type { OutputNames } from "../selection/names.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { ConstantItem, FunctionItem } from "../tree/item.js";
import { Tree } from "../tree/tree.js";
import { writeBody } from "./body.js";
import { constantValue } from "./constant.js";
import { Frame } from "./frame.js";
import { Link } from "./link.js";
import { Plan } from "./plan.js";
import { Source } from "./source.js";
import { writeStruct } from "./struct.js";
import { valueType } from "./typing.js";

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    const code: borrow<Verified> = program.rows.instances.at(id).code;
    const source = new Source(program, layout, code, layout.bodies.instance(id));
    const binding = link.instance(id);
    let frame = new Frame(link, code.body.rows.slots.count());
    const plan = new Plan(source);
    const routine = writeBody(frame, source, plan, program.rows.instances.at(id).signature.result);
    link.item(new FunctionItem(binding, routine));
}

function writeConstant(link: mut<Link>, program: Program, id: ModuleConstantId): void {
    const row = program.rows.moduleConstants.at(id);
    const value = constantValue(link, program, row.value);
    const text = is<TextConstant>(program.rows.constants.at(row.value));
    const type = text ? link.plain(intrinsicStaticString) : valueType(link, row.type);
    const binding = link.constant(id);
    link.item(new ConstantItem(binding, type, value));
}

// The structs of one module, or of the module with the records and unions.
function writeStructs(link: mut<Link>, names: OutputNames, module: ModuleId | null): void {
    for (let position: uint32 = 0; position < names.structs.count(); position += 1) {
        const row = names.structs.row(position);
        const own = row.module;
        const here = own === null ? module === null : module !== null && own.same(module);
        if (here) writeStruct(link, row.type);
    }
}

function finished(link: owned<Link>, runtime: mut<RuntimeFiles>): Tree | MojoDiagnostic {
    const refusal = link.refusal;
    if (refusal !== null) return refusal;
    link.finish(runtime);
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}

// Writes one output module, and adds the runtime files that it uses.
export function emitModule(program: Program, layout: Layout, names: OutputNames, file: uint32, runtime: mut<RuntimeFiles>): Tree | MojoDiagnostic {
    const module: borrow<OutputModule> = names.modules.at(file);
    let link = new Link(program, layout, names, module.module);
    writeStructs(link, names, module.module);
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) {
        if (!link.refused()) writeConstant(link, program, module.constants.at(position));
    }
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        if (!link.refused()) writeFunction(link, program, layout, module.functions.at(position));
    }
    return finished(move(link), runtime);
}

// Writes the module with the structs of records and unions, which belong to no module of the program.
export function emitTypes(program: Program, layout: Layout, names: OutputNames, runtime: mut<RuntimeFiles>): Tree | MojoDiagnostic {
    let link = new Link(program, layout, names, null);
    writeStructs(link, names, null);
    return finished(move(link), runtime);
}
