import type { ImplicitlyCopyable } from "@platform/core";

// A name that Mojo offers in every module without an import.
class Intrinsic implements ImplicitlyCopyable {
    readonly name: string;
    // What stands behind the name and a point.
    readonly member: string | null;

    constructor(name: string, member: string | null) {
        this.name = name;
        this.member = member;
    }
}

export type { Intrinsic };

export const intrinsicBool = new Intrinsic("Bool", null);
export const intrinsicInt8 = new Intrinsic("Int8", null);
export const intrinsicInt16 = new Intrinsic("Int16", null);
export const intrinsicInt32 = new Intrinsic("Int32", null);
export const intrinsicInt64 = new Intrinsic("Int64", null);
export const intrinsicUInt8 = new Intrinsic("UInt8", null);
export const intrinsicUInt16 = new Intrinsic("UInt16", null);
export const intrinsicUInt32 = new Intrinsic("UInt32", null);
export const intrinsicUInt64 = new Intrinsic("UInt64", null);
export const intrinsicFloat32 = new Intrinsic("Float32", null);
export const intrinsicFloat64 = new Intrinsic("Float64", null);
export const intrinsicString = new Intrinsic("String", null);
// The type of a text that is written in the program.
export const intrinsicStaticString = new Intrinsic("StaticString", null);
export const intrinsicNever = new Intrinsic("Never", null);

// The numbers as a function of the runtime is told about them.
export const intrinsicKindInt8 = new Intrinsic("DType", "int8");
export const intrinsicKindInt16 = new Intrinsic("DType", "int16");
export const intrinsicKindInt32 = new Intrinsic("DType", "int32");
export const intrinsicKindInt64 = new Intrinsic("DType", "int64");
export const intrinsicKindUInt8 = new Intrinsic("DType", "uint8");
export const intrinsicKindUInt16 = new Intrinsic("DType", "uint16");
export const intrinsicKindUInt32 = new Intrinsic("DType", "uint32");
export const intrinsicKindUInt64 = new Intrinsic("DType", "uint64");

// Whether a binding with this name hides the one of Mojo.
export function intrinsicName(name: string): boolean {
    return name === "Bool" || name === "Int8" || name === "Int16" || name === "Int32" || name === "Int64" || name === "UInt8"
        || name === "UInt16" || name === "UInt32" || name === "UInt64" || name === "Float32" || name === "Float64"
        || name === "String" || name === "StaticString" || name === "Never" || name === "DType";
}
