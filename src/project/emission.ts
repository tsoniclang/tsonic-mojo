import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/boundary";
import type { Program } from "@program/program";
import { Reach } from "@program/reach";
import { is, move, type owned, type uint32 } from "@platform/core";
import { canFail } from "../emit/fault.js";
import { emitModule, emitTypes } from "../emit/module.js";
import { Layout } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { RuntimeFiles } from "../runtime/files.js";
import { MojoDiagnostic } from "../selection/diagnostic.js";
import { selectExports } from "../selection/exports.js";
import { selectLinks } from "../selection/links.js";
import { filePath, OutputModules } from "../selection/modules.js";
import { OutputNames } from "../selection/names.js";
import type { MojoOptions } from "../selection/options.js";
import { typesModule } from "../selection/structs.js";
import { MojoFile } from "./files.js";
import { startModule } from "./start.js";

// A function that the caller of the output can use: its module as a path with points, its name there and in the source, and
// whether it can fail.
export class MojoExport {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;

    constructor(name: string, module: string, symbol: string, fails: boolean) {
        this.name = name;
        this.module = module;
        this.symbol = symbol;
        this.fails = fails;
    }
}

export class MojoProject {
    readonly files: List<MojoFile>;
    // The names of the runtime files that the caller copies.
    readonly runtime: List<string>;
    readonly exports: List<MojoExport>;

    constructor(files: owned<List<MojoFile>>, runtime: owned<List<string>>, exports: owned<List<MojoExport>>) {
        this.files = move(files);
        this.runtime = move(runtime);
        this.exports = move(exports);
    }
}

// One of the two is null.
export class MojoEmission {
    readonly project: MojoProject | null;
    readonly diagnostic: MojoDiagnostic | null;

    constructor(project: owned<MojoProject | null>, diagnostic: MojoDiagnostic | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: MojoDiagnostic): MojoEmission { return new MojoEmission(null, diagnostic); }

function describe(program: Program, names: OutputNames, entries: List<Entry>): List<MojoExport> {
    let result = createList<MojoExport>();
    for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
        const entry = rowAt(entries, position);
        const instance = program.rows.instances.at(entry.instance);
        const module = names.modules.path(instance.module);
        appendRow(result, new MojoExport(entry.name, module, names.instance(entry.instance), canFail(instance.code)));
    }
    return move(result);
}

export function emitProject(program: Program, options: MojoOptions): MojoEmission {
    const entries = selectExports(program, options);
    if (is<MojoDiagnostic>(entries)) return refused(entries);
    const reach = new Reach(program, entries);
    const functions = selectLinks(program, reach.externals, reach.origins, options.links);
    if (is<MojoDiagnostic>(functions)) return refused(functions);
    const layout = new Layout(program);
    const names = new OutputNames(program, reach, layout.bodies, new OutputModules(program, reach), move(functions));
    let runtime = new RuntimeFiles();
    let files = createList<MojoFile>();
    for (let file: uint32 = 0; file < names.modules.count(); file += 1) {
        const tree = emitModule(program, layout, names, file, runtime);
        if (is<MojoDiagnostic>(tree)) return refused(tree);
        appendRow(files, new MojoFile(filePath(names.modules.at(file).path), printModule(tree)));
    }
    if (names.structs.common()) {
        const types = emitTypes(program, layout, names, runtime);
        if (is<MojoDiagnostic>(types)) return refused(types);
        appendRow(files, new MojoFile(filePath(typesModule), printModule(types)));
    }
    const exports = describe(program, names, entries);
    if (program.main !== null) {
        const main = rowAt(exports, 0);
        appendRow(files, startModule(runtime, main.module, main.symbol, main.fails));
    }
    let used = createList<string>();
    for (let position: uint32 = 0; position < runtime.count(); position += 1) appendRow(used, runtime.at(position));
    return new MojoEmission(new MojoProject(move(files), move(used), move(exports)), null);
}
