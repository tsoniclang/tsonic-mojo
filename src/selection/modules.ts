import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { type borrow, Error, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import type { ModuleId, ModuleKey } from "@source/project";
import { concat, decimal } from "../platform/format.js";
import type { Constructors } from "./constructors.js";
import type { OutputStructs } from "./structs.js";

const folder = "tsonic_program";

// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    // The names of the folders and of the file, with points between them.
    readonly path: string;
    functions: IdList<InstanceKey>;
    constants: IdList<ModuleConstantKey>;
    closures: IdList<ClosureKey>;

    constructor(module: ModuleId, path: string) {
        this.module = module;
        this.path = path;
        this.functions = new IdList<InstanceKey>();
        this.constants = new IdList<ModuleConstantKey>();
        this.closures = new IdList<ClosureKey>();
    }
}

function part(text: string, start: uint32, end: uint32): string {
    const result = sliceUnits(text, start, end);
    if (result === null) throw new Error("Split a character of a path");
    return result;
}

// The text with another one in every place of `old`.
function exchanged(text: string, old: string, other: string): string {
    let result = "";
    let start: uint32 = 0;
    while (true) {
        const found = findUnits(text, old, start);
        if (found === null) return concat(result, part(text, start, unitLength(text)));
        result = concat(concat(result, part(text, start, found)), other);
        start = found + unitLength(old);
    }
}

// `src/a.b.ts` of the package `@x/y` is `tsonic_program.@x.y.src.a_b`. A point can only separate names, and the names are
// written in backticks, which they cannot contain.
function pathOf(packageInstance: string, module: string): string {
    // The declarations of the language itself.
    if (module === "") return concat(folder, ".library");
    const length = unitLength(module);
    const source = length > 3 && part(module, length - 3, length) === ".ts" ? part(module, 0, length - 3) : module;
    const plain = exchanged(exchanged(concat(concat(packageInstance, "/"), source), ".", "_"), "`", "_");
    return concat(concat(folder, "."), exchanged(plain, "/", "."));
}

// All folders in a path, from the outermost one.
function folders(known: mut<TextIndex>, path: string): void {
    let end = findUnits(path, ".", 0);
    while (end !== null) {
        known.intern(part(path, 0, end));
        end = findUnits(path, ".", end + 1);
    }
}

// The modules of the program that become a file. A constructor belongs to its struct, in their order.
export class OutputModules {
    private rows: List<OutputModule>;
    // By module: the position of its file plus one.
    private positions: Uint32Vector;

    constructor(program: Program, reach: Reach, structs: OutputStructs, constructors: Constructors) {
        const count = program.rows.modules.count();
        this.rows = createList<OutputModule>();
        this.positions = zeros(count);
        const needed = neededModules(program, reach, structs);
        // A file cannot have the name of a folder beside it.
        let known = new TextIndex(0xffff_fff0);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (needed.at(position) === 0) continue;
            const row = program.rows.modules.at(new Id<ModuleKey>(position));
            folders(known, pathOf(row.packageInstance, row.name));
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (needed.at(position) === 0) continue;
            const id = new Id<ModuleKey>(position);
            const row = program.rows.modules.at(id);
            const file = rowCount(this.rows);
            const path = freePath(known, pathOf(row.packageInstance, row.name));
            appendRow(this.rows, new OutputModule(id, path));
            this.positions.replace(position, file + 1);
        }
        for (let position: uint32 = 0; position < reach.instances.count(); position += 1) {
            if (reach.instances.at(position) === 0) continue;
            const id = new Id<InstanceKey>(position);
            if (constructors.type(id) !== null) continue;
            const file = this.position(program.rows.instances.at(id).module);
            editRow(this.rows, file).functions.append(id);
        }
        for (let position: uint32 = 0; position < reach.bodies.count(); position += 1) {
            const body = reach.bodies.at(position);
            if (body < reach.instances.count()) continue;
            const file = this.position(reach.homes.at(position));
            editRow(this.rows, file).closures.append(new Id<ClosureKey>(body - reach.instances.count()));
        }
        for (let position: uint32 = 0; position < reach.constants.count(); position += 1) {
            if (reach.constants.at(position) === 0) continue;
            const id = new Id<ModuleConstantKey>(position);
            const file = this.position(program.rows.moduleConstants.at(id).module);
            editRow(this.rows, file).constants.append(id);
        }
    }

    count(): uint32 { return rowCount(this.rows); }
    at(file: uint32): borrow<OutputModule, this> { return rowAt(this.rows, file); }

    private position(module: ModuleId): uint32 {
        const position = this.positions.at(module.position);
        if (position === 0) throw new Error("A module without output");
        return position - 1;
    }

    path(module: ModuleId): string { return this.at(this.position(module)).path; }
}

function freePath(known: mut<TextIndex>, wanted: string): string {
    let path = wanted;
    for (let number: uint32 = 1; known.lookup(path) !== null; number += 1) path = concat(concat(wanted, "_"), decimal(number));
    known.intern(path);
    return path;
}

function neededModules(program: Program, reach: Reach, structs: OutputStructs): Uint32Vector {
    let needed = zeros(program.rows.modules.count());
    for (let position: uint32 = 0; position < structs.count(); position += 1) {
        const module = structs.row(position).module;
        if (module !== null) needed.replace(module.position, 1);
    }
    for (let position: uint32 = 0; position < reach.instances.count(); position += 1) {
        if (reach.instances.at(position) === 0) continue;
        needed.replace(program.rows.instances.at(new Id<InstanceKey>(position)).module.position, 1);
    }
    for (let position: uint32 = 0; position < reach.constants.count(); position += 1) {
        if (reach.constants.at(position) === 0) continue;
        needed.replace(program.rows.moduleConstants.at(new Id<ModuleConstantKey>(position)).module.position, 1);
    }
    return move(needed);
}

// Where the file is in the output.
export function filePath(path: string): string { return concat(exchanged(path, ".", "/"), ".mojo"); }
