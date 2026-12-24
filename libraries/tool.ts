// What only the platform can do for the command. `tool.mjs` has the code for Node, and `tool.mojo` that for the finished command.
import type { InputBytes } from "@platform/input";

export declare function input(content: owned<uint8[]>): InputBytes;
// The program and its version.
export declare function program(): string;
// The folder in which the package `tsonic_runtime` stands, with the files that an output can need.
export declare function runtime(): string;
// The version of the Mojo that the environment of a folder has, for example `1.3.0`. An empty text if there is none.
export declare function version(folder: string): string;
// The folders in which `mojo build` looks for packages, in their order.
export declare function searched(folder: string): string[];
// What `mojo doc` prints for the package at `path`. `beside` is a folder with packages that it imports, or empty.
export declare function documentation(folder: string, path: string, beside: string): string;
// A text that is another one if a file at `path` or below it is another one.
export declare function contentOf(path: string): string;
