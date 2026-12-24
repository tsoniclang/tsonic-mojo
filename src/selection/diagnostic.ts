import type { Origin } from "@core/origin";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/program";

class TargetCode implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
}

export type { TargetCode };

export const codeLink = new TargetCode("MOJO_LINK");
export const codeExport = new TargetCode("MOJO_EXPORT");
// Something that this target does not have yet.
export const codeUnsupported = new TargetCode("MOJO_UNSUPPORTED");

// The path of a source module, with a line and a column from 1.
export class SourceSite implements ImplicitlyCopyable {
    readonly path: string;
    readonly line: uint32;
    readonly column: uint32;

    constructor(path: string, line: uint32, column: uint32) {
        this.path = path;
        this.line = line;
        this.column = column;
    }
}

// Why a program that the frontend accepted cannot be emitted. The site is null if the options are the cause.
export class MojoDiagnostic implements ImplicitlyCopyable {
    readonly code: string;
    readonly message: string;
    readonly site: SourceSite | null;

    constructor(code: TargetCode, message: string, site: SourceSite | null) {
        this.code = code.label;
        this.message = message;
        this.site = site;
    }
}

export function siteOf(program: Program, origin: Origin): SourceSite {
    const site = program.site(origin);
    const position = program.position(site.module, site.start);
    return new SourceSite(program.rows.modules.at(site.module).path, position.line + 1, position.column + 1);
}
