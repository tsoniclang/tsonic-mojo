import type { InstanceId, ModuleConstantId } from "@core/key";
import { TextConstant } from "@core/constant";
import type { Verified } from "@core/verified";
import type { Program } from "@program/program";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import type { RuntimeFiles } from "../runtime/files.js";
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

// Writes one output module, and adds the runtime files that it uses.
export function emitModule(program: Program, layout: Layout, names: OutputNames, file: uint32, runtime: mut<RuntimeFiles>): Tree {
    const module: borrow<OutputModule> = names.modules.at(file);
    let link = new Link(program, layout, names, module.module);
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) writeConstant(link, program, module.constants.at(position));
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) writeFunction(link, program, layout, module.functions.at(position));
    link.finish(runtime);
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}
