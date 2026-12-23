import type { ImplicitlyCopyable } from "@platform/core";

// A name that Mojo offers in every module without an import.
class Intrinsic implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
}

export type { Intrinsic };

export const intrinsicBool = new Intrinsic("Bool");
export const intrinsicInt8 = new Intrinsic("Int8");
export const intrinsicInt16 = new Intrinsic("Int16");
export const intrinsicInt32 = new Intrinsic("Int32");
export const intrinsicInt64 = new Intrinsic("Int64");
export const intrinsicUInt8 = new Intrinsic("UInt8");
export const intrinsicUInt16 = new Intrinsic("UInt16");
export const intrinsicUInt32 = new Intrinsic("UInt32");
export const intrinsicUInt64 = new Intrinsic("UInt64");
export const intrinsicFloat32 = new Intrinsic("Float32");
export const intrinsicFloat64 = new Intrinsic("Float64");
export const intrinsicString = new Intrinsic("String");
export const intrinsicNever = new Intrinsic("Never");

// Whether a binding with this name hides the one of Mojo.
export function intrinsicName(name: string): boolean {
    return name === "Bool" || name === "Int8" || name === "Int16" || name === "Int32" || name === "Int64" || name === "UInt8"
        || name === "UInt16" || name === "UInt32" || name === "UInt64" || name === "Float32" || name === "Float64"
        || name === "String" || name === "Never";
}
