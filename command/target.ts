// The target `mojo`.
import { Id } from "@base/identity/id";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import type { Entry as ProgramEntry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, NewFile, Target } from "@command/target";
import { join } from "node:path";
import { createOptions, emitMojo, selectEntry } from "../src/index";
import { MojoProject } from "../src/project/emission";
import { MojoOptions } from "../src/selection/options";
import { Reader } from "../libraries/describe";
import { input } from "../libraries/bytes";
import { dependencies } from "../libraries/find";
import { pinned } from "../libraries/standard";
import { program, runtime } from "../libraries/tool";
import { created } from "./create";
import { describe } from "./describe";
import { link } from "./links";
import { manifestText } from "./manifest";
import { configure } from "./settings";

export class Mojo implements Target {
    private reader: Reader;

    constructor() { this.reader = new Reader(); }

    name(): string { return "mojo"; }
    program(): string { return program(); }
    ending(): string { return ".mojo"; }
    input(content: owned<uint8[]>): InputBytes { return input(move(content)); }
    configure(this: mut<Mojo>, own: mut<Fields>, plan: mut<Plan>): void { configure(own, plan); }

    installed(folder: string, application: boolean): Installed[] {
        const rows = dependencies(folder, application);
        let result: Installed[] = [];
        for (let position: uint32 = 0; position < rows.count; position += 2) result.add(new Installed(rows[position], rows[position + 1]));
        return move(result);
    }

    describe(this: mut<Mojo>, question: Question, answer: mut<Answer>): void { describe(this.reader, question, answer); }

    emit(this: mut<Mojo>, program: Program, plan: Plan, output: mut<Output>): void {
        let options = createOptions();
        for (const entry of plan.entries) select(program, entry, options, output);
        link(program, plan, options, this.reader, output);
        if (output.refusals.count > 0) return;
        const emission = emitMojo(program, options);
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) output.refuse(refused.code, refused.message);
            else output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
        }
        const project: borrow<MojoProject | null> = emission.project;
        if (project !== null) write(project, output, plan.output);
    }

    created(folder: string, library: boolean): NewFile[] { return created(); }
}

function write(project: MojoProject, output: mut<Output>, folder: string): void {
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file = rowAt(project.files, position);
        output.text(file.path, file.text);
    }
    for (let position: uint32 = 0; position < rowCount(project.runtime); position += 1) {
        const name = rowAt(project.runtime, position);
        output.copy(`tsonic_runtime/${name}.mojo`, join(runtime(), `tsonic_runtime/${name}.mojo`));
    }
    output.text("manifest.json", manifestText(project.manifest, program(), pinned));
    if (!project.manifest.start) return;
    let words: string[] = [];
    for (let position: uint32 = 0; position < rowCount(project.manifest.options); position += 1) words.add(rowAt(project.manifest.options, position));
    const place = shown(folder);
    output.next(`mojo build -I ${place} ${words.join(" ")} ${place}/start.mojo -o app`);
}

// The function of the package itself that a caller of the output can use.
function select(program: Program, entry: Entry, options: mut<MojoOptions>, output: mut<Output>): void {
    for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
        const row = program.rows.entries.at(new Id<ProgramEntry>(position));
        const module = program.rows.modules.at(row.root);
        if (module.packageInstance !== "project" || module.name !== entry.module || row.name !== entry.name) continue;
        selectEntry(options, position);
        return;
    }
    output.refuse("MOJO_EXPORT", `${entry.module} does not export a function ${entry.name} that code of Mojo can call.`);
}
