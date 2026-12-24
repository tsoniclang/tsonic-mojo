import type { Widen } from "@core/build";
import type { Test } from "@core/compute";
import type { mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Variables } from "./variable.js";

// Whether one of these arms is there.
export function test(frame: mut<Frame>, source: Source, variables: Variables, operation: Test): void {
    frame.link.refuse("a test of a union");
}

// A value, or a union with fewer arms, as a value of a union.
export function widen(frame: mut<Frame>, source: Source, variables: Variables, operation: Widen): void {
    frame.link.refuse("a value in a wider union");
}
