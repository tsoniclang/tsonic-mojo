import { is, move, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { Refusal } from "@program/targets/refusal";
import { kindTask } from "@types/domains/domains";
import { placeText } from "../emit/frame/link.js";
import { emitFrames, emitModule, emitTypes } from "../emit/module.js";
import { Layout } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { checkAttributes } from "../selection/attributes.js";
import { checkArguments } from "../selection/arguments.js";
import { selectExports } from "../selection/exports.js";
import { framesModule } from "../selection/frames.js";
import { includeDevices } from "../selection/kernels.js";
import { selectLinks } from "../selection/links.js";
import { filePath } from "../selection/modules.js";
import { OutputNames } from "../selection/names.js";
import type { MojoOptions } from "../selection/options.js";
import { typesModule } from "../selection/structs.js";
import { MojoFile } from "./files.js";
import { MojoExport, MojoManifest } from "./manifest.js";
import { Entrance, startModule } from "./start.js";

export class MojoProject {
    readonly files: List<MojoFile>;
    readonly manifest: MojoManifest;

    constructor(files: owned<List<MojoFile>>, manifest: owned<MojoManifest>) {
        this.files = move(files);
        this.manifest = move(manifest);
    }
}

// One of the two is null.
export class MojoEmission {
    readonly project: MojoProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<MojoProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): MojoEmission { return new MojoEmission(null, diagnostic); }

function describe(program: Program, layout: Layout, names: OutputNames, entries: List<Entry>): List<MojoExport> {
    let result = createList<MojoExport>();
    for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
        const entry = rowAt(entries, position);
        const instance = program.rows.instances.at(entry.instance);
        const module = names.modules.path(instance.module);
        // A task keeps its error.
        const body = layout.bodies.instance(entry.instance);
        const fails = !names.frames.has(body) && layout.raising.body(body);
        const waits = program.types.kind(instance.signature.result).same(kindTask);
        appendRow(result, new MojoExport(entry.name, module, names.instance(entry.instance), fails, waits));
    }
    return move(result);
}

export function emitProject(program: Program, options: MojoOptions): MojoEmission {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return refused(entries);
    let reach = new Reach(program, entries);
    includeDevices(program, reach);
    const functions = selectLinks(program, reach.externals, reach.origins, options.links);
    if (is<Refusal>(functions)) return refused(functions);
    const layout = new Layout(program, functions.looped());
    const invalid = checkArguments(program, layout, reach, options.links);
    if (invalid !== null) return refused(invalid);
    const names = new OutputNames(program, reach, layout, move(functions));
    const problem = checkAttributes(program, layout, names);
    if (problem !== null) return refused(problem);
    let files = createList<MojoFile>();
    for (let file: uint32 = 0; file < names.modules.count(); file += 1) {
        const tree = emitModule(program, layout, names, file, options.test);
        appendRow(files, new MojoFile(filePath(names.modules.at(file).path), printModule(tree)));
    }
    if (names.structs.common() || layout.steps.any()) {
        const types = emitTypes(program, layout, names, options.test);
        appendRow(files, new MojoFile(filePath(typesModule), printModule(types)));
    }
    const steps = names.frames.stepped(layout) || rowCount(names.functions.edges) !== 0;
    if (steps) {
        const frames = emitFrames(program, layout, names, options.test);
        appendRow(files, new MojoFile(filePath(framesModule), printModule(frames)));
    }
    const exports = describe(program, layout, names, entries);
    if (program.main !== null) {
        const main = rowAt(exports, 0);
        const instance = program.rows.instances.at(rowAt(entries, 0).instance);
        const looped = layout.looped(layout.bodies.instance(rowAt(entries, 0).instance));
        const place = placeText(program, instance.origin);
        appendRow(files, startModule(new Entrance(main, looped, steps, place)));
    }
    let paths = createList<string>();
    for (let position: uint32 = 0; position < rowCount(files); position += 1) appendRow(paths, rowAt(files, position).path);
    const manifest = new MojoManifest(program.main !== null, move(paths), move(exports));
    return new MojoEmission(new MojoProject(move(files), move(manifest)), null);
}
