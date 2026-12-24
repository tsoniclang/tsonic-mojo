import { IdList } from "@base/id-list";
import { TextConstant } from "@core/constant";
import type { InstanceId, ModuleConstantId } from "@core/key";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { Refusal } from "@program/refusal";
import type { ModuleId } from "@source/project";
import { kindSequence, kindUnion } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { homeKept } from "../layout/constant.js";
import type { Layout } from "../layout/layout.js";
import { dispatched } from "../layout/union.js";
import type { RuntimeFiles } from "../runtime/files.js";
import type { OutputModule } from "../selection/modules.js";
import type { OutputNames } from "../selection/names.js";
import { intrinsicStaticString } from "../tree/intrinsic.js";
import { ConstantItem, FunctionItem } from "../tree/item.js";
import { type Parameter, Routine } from "../tree/routine.js";
import { Return, type Statement } from "../tree/statement.js";
import { Tree } from "../tree/tree.js";
import { Outcome } from "../tree/type.js";
import { activation } from "./activation.js";
import { writeClosure } from "./arrow.js";
import { constantValue } from "./constant.js";
import { writeDispatch } from "./dispatch.js";
import type { ExpressionId } from "./expression.js";
import { writeFrames } from "./frames.js";
import { Link } from "./link.js";
import { instanceBody } from "./routine.js";
import { writeSequence } from "./sequence.js";
import { writeSteps } from "./step.js";
import { writeStruct } from "./struct.js";
import { valueType } from "./typing.js";
import { writeUnion } from "./variant.js";

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    const binding = link.instance(id);
    const waits = link.names.frames.has(layout.bodies.instance(id));
    const routine = waits ? activation(link, program, layout, layout.bodies.instance(id)) : instanceBody(link, program, layout, id, new IdList<Parameter>());
    link.item(new FunctionItem(binding, routine));
}

// The function that makes a constant which the loop keeps. It has the name of the constant.
function writeMaker(link: mut<Link>, id: ModuleConstantId, type: TypeId, value: ExpressionId): void {
    const result = valueType(link, type);
    const last = link.tree.addStatement(new Return(value));
    let statements = new IdList<Statement>();
    statements.append(last);
    const body = link.tree.block(statements);
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const binding = link.constant(id);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(result, null), body)));
}

function writeConstant(link: mut<Link>, program: Program, id: ModuleConstantId): void {
    const row = program.rows.moduleConstants.at(id);
    const value = constantValue(link, program, row.value);
    if (link.layout.bits.home(program, row.value).same(homeKept)) return writeMaker(link, id, row.type, value);
    const text = is<TextConstant>(program.rows.constants.at(row.value));
    const type = text ? link.plain(intrinsicStaticString) : valueType(link, row.type);
    const binding = link.constant(id);
    link.item(new ConstantItem(binding, type, value));
}

// The structs of one module, or of the module with the records and unions.
function writeStructs(link: mut<Link>, program: Program, layout: Layout, names: OutputNames, module: ModuleId | null): void {
    for (let position: uint32 = 0; position < names.structs.count(); position += 1) {
        const row = names.structs.row(position);
        const own = row.module;
        const here = own === null ? module === null : module !== null && own.same(module);
        const kind = link.program.types.kind(row.type);
        if (!here || link.refused()) continue;
        link.origin = null;
        if (dispatched(kind)) writeDispatch(link, row.type);
        else if (kind.same(kindSequence)) writeSequence(link, row.type);
        else if (kind.same(kindUnion)) writeUnion(link, row.type);
        else writeStruct(link, program, layout, row.type);
    }
}

function finished(link: owned<Link>, runtime: mut<RuntimeFiles>): Tree | Refusal {
    const refusal = link.refusal;
    if (refusal !== null) return refusal;
    link.finish(runtime);
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}

// Writes one output module, and adds the runtime files that it uses.
export function emitModule(program: Program, layout: Layout, names: OutputNames, file: uint32, runtime: mut<RuntimeFiles>): Tree | Refusal {
    const module: borrow<OutputModule> = names.modules.at(file);
    let link = new Link(program, layout, names, module.module, false);
    writeStructs(link, program, layout, names, module.module);
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) {
        if (!link.refused()) writeConstant(link, program, module.constants.at(position));
    }
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        if (!link.refused()) writeFunction(link, program, layout, module.functions.at(position));
    }
    for (let position: uint32 = 0; position < module.closures.count(); position += 1) {
        if (!link.refused()) writeClosure(link, program, layout, module.closures.at(position));
    }
    return finished(move(link), runtime);
}

// Writes the module with what belongs to no module of the program: the structs of records and unions, and the releases by steps.
export function emitTypes(program: Program, layout: Layout, names: OutputNames, runtime: mut<RuntimeFiles>): Tree | Refusal {
    let link = new Link(program, layout, names, null, true);
    writeStructs(link, program, layout, names, null);
    if (!link.refused()) writeSteps(link);
    return finished(move(link), runtime);
}

// Writes the module with a branch for each frame of the program.
export function emitFrames(program: Program, layout: Layout, names: OutputNames, runtime: mut<RuntimeFiles>): Tree | Refusal {
    let link = new Link(program, layout, names, null, false);
    writeFrames(link);
    return finished(move(link), runtime);
}
