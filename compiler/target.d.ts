export type MojoOptions = Handle<"MojoOptions">;

export type TargetCode = "MOJO_EXPORT" | "MOJO_LINK" | "MOJO_UNSUPPORTED";

export interface ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;
}
export interface MojoFile { readonly path: string; readonly text: string }
export interface MojoExport {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
}
export interface MojoManifest {
    readonly start: boolean;
    readonly files: readonly string[];
    readonly exports: readonly MojoExport[];
    readonly options: readonly string[];
}
export interface MojoProject {
    readonly files: readonly MojoFile[];
    readonly runtime: readonly string[];
    readonly manifest: MojoManifest;
}
export interface MojoDiagnostic {
    readonly code: TargetCode;
    readonly message: string;
    readonly site: { readonly instance: string; readonly source: string; readonly start: number; readonly path: string; readonly line: number; readonly column: number } | null;
}
export type MojoEmission =
    | { readonly project: MojoProject; readonly diagnostic: null }
    | { readonly project: null; readonly diagnostic: MojoDiagnostic };

export function createOptions(): MojoOptions;
export function selectEntry(options: MojoOptions, entry: number): void;
export function externals(program: Program): readonly ExternalSite[];
export function linkFunction(options: MojoOptions, id: string, module: string, name: string): void;
export function emitMojo(program: Program, options: MojoOptions): MojoEmission;
