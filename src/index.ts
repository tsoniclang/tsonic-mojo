import { Id } from "@base/id";
import type { ExternalKey } from "@core/key";
import { type ImplicitlyCopyable, invalidRange, isUint32, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List } from "@platform/list";
import type { Program } from "@program/program";
import { emitProject, type MojoEmission } from "./project/emission.js";
import { FunctionLink } from "./selection/links.js";
import { MojoOptions } from "./selection/options.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

export function createOptions(): MojoOptions { return new MojoOptions(); }

export function selectEntry(options: mut<MojoOptions>, entry: uint32): void {
    // Nothing after this file asks whether a position is an unsigned number of 32 bits.
    if (!isUint32(entry)) invalidRange("Invalid position");
    options.select(entry);
}

// A function without a body: its id, its package, its module and its name there.
export class ExternalSite implements ImplicitlyCopyable {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;

    constructor(id: string, instance: string, source: string, name: string) {
        this.id = id;
        this.instance = instance;
        this.source = source;
        this.name = name;
    }
}

export function externals(program: Program): List<ExternalSite> {
    let result = createList<ExternalSite>();
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) {
        const row = program.rows.externals.at(new Id<ExternalKey>(position));
        const module = program.rows.modules.at(row.module);
        appendRow(result, new ExternalSite(row.rules.id, module.packageInstance, module.name, row.name));
    }
    return move(result);
}

// The function of Mojo behind the one with this id. The module is a path of names with points between them.
export function linkFunction(options: mut<MojoOptions>, id: string, module: string, name: string): void {
    options.links.add(id, new FunctionLink(module, name));
}

export function emitMojo(program: Program, options: MojoOptions): MojoEmission { return emitProject(program, options); }
