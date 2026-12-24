import { is, move, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/boundary";
import type { Program } from "@program/program";
import { Reach } from "@program/reach";
import { Refusal } from "@program/refusal";
import { kindTask } from "@types/domains";
import { placeText } from "../emit/link.js";
import { emitFrames, emitModule, emitTypes } from "../emit/module.js";
import { Layout } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { RuntimeFiles } from "../runtime/files.js";
import { selectExports } from "../selection/exports.js";
import { framesModule } from "../selection/frames.js";
import { selectLinks } from "../selection/links.js";
import { filePath } from "../selection/modules.js";
import { OutputNames } from "../selection/names.js";
import type { MojoOptions } from "../selection/options.js";
import { typesModule } from "../selection/structs.js";
import { MojoFile } from "./files.js";
import { MojoExport, MojoManifest } from "./manifest.js";
import { buildOptions } from "./options.js";
import { Entrance, startModule } from "./start.js";

export class MojoProject {
    readonly files: List<MojoFile>;
    // The names of the runtime files that the caller copies.
    readonly runtime: List<string>;
    readonly manifest: MojoManifest;

    constructor(files: owned<List<MojoFile>>, runtime: owned<List<string>>, manifest: owned<MojoManifest>) {
        this.files = move(files);
        this.runtime = move(runtime);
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
        appendRow(result, new MojoExport(entry.name, module, names.instance(entry.instance), fails));
    }
    return move(result);
}

export function emitProject(program: Program, options: MojoOptions): MojoEmission {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return refused(entries);
    const reach = new Reach(program, entries);
    const functions = selectLinks(program, reach.externals, reach.origins, options.links);
    if (is<Refusal>(functions)) return refused(functions);
    const layout = new Layout(program, functions.looped());
    const names = new OutputNames(program, reach, layout.bodies, move(functions));
    let runtime = new RuntimeFiles();
    let files = createList<MojoFile>();
    for (let file: uint32 = 0; file < names.modules.count(); file += 1) {
        const tree = emitModule(program, layout, names, file, runtime);
        if (is<Refusal>(tree)) return refused(tree);
        appendRow(files, new MojoFile(filePath(names.modules.at(file).path), printModule(tree)));
    }
    if (names.structs.common() || layout.steps.any()) {
        const types = emitTypes(program, layout, names, runtime);
        if (is<Refusal>(types)) return refused(types);
        appendRow(files, new MojoFile(filePath(typesModule), printModule(types)));
    }
    const steps = names.frames.stepped(layout);
    if (steps) {
        const frames = emitFrames(program, layout, names, runtime);
        if (is<Refusal>(frames)) return refused(frames);
        appendRow(files, new MojoFile(filePath(framesModule), printModule(frames)));
    }
    const exports = describe(program, layout, names, entries);
    if (program.main !== null) {
        const main = rowAt(exports, 0);
        const instance = program.rows.instances.at(rowAt(entries, 0).instance);
        const waits = program.types.kind(instance.signature.result).same(kindTask);
        const looped = layout.looped(layout.bodies.instance(rowAt(entries, 0).instance));
        const place = placeText(program, instance.origin);
        appendRow(files, startModule(runtime, new Entrance(main, waits, looped, steps, place)));
    }
    let used = createList<string>();
    for (let position: uint32 = 0; position < runtime.count(); position += 1) appendRow(used, runtime.at(position));
    let paths = createList<string>();
    for (let position: uint32 = 0; position < rowCount(files); position += 1) appendRow(paths, rowAt(files, position).path);
    const manifest = new MojoManifest(program.main !== null, move(paths), move(exports), buildOptions());
    return new MojoEmission(new MojoProject(move(files), move(used), move(manifest)), null);
}
