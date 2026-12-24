import type { ExternalId } from "@core/key";
import type { Program } from "@program/program";

// A native file of the program: a module of Mojo beside a module of Tsonic. The output has a copy of it.
export function nativeModule(program: Program, external: ExternalId): string | null { return null; }
