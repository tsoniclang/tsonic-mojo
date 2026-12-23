import { Error } from "@platform/core";
import type { Program } from "@program/program";
import { domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64,
    domainUInt8, type NumericDomain } from "@names/standard";
import { kindBoolean, kindError, kindIndex, kindNever, kindString, numeric } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { type RuntimeName, runtimeFailure } from "../runtime/catalog.js";
import { type Intrinsic, intrinsicBool, intrinsicFloat32, intrinsicFloat64, intrinsicInt16, intrinsicInt32, intrinsicInt64, intrinsicInt8,
    intrinsicNever, intrinsicString, intrinsicUInt16, intrinsicUInt32, intrinsicUInt64, intrinsicUInt8 } from "../tree/intrinsic.js";

export function numberType(domain: NumericDomain): Intrinsic {
    if (domain.same(domainInt32)) return intrinsicInt32;
    if (domain.same(domainUInt32)) return intrinsicUInt32;
    if (domain.same(domainInt64)) return intrinsicInt64;
    if (domain.same(domainUInt64)) return intrinsicUInt64;
    if (domain.same(domainFloat64)) return intrinsicFloat64;
    if (domain.same(domainFloat32)) return intrinsicFloat32;
    if (domain.same(domainInt8)) return intrinsicInt8;
    if (domain.same(domainUInt8)) return intrinsicUInt8;
    if (domain.same(domainInt16)) return intrinsicInt16;
    if (domain.same(domainUInt16)) return intrinsicUInt16;
    throw new Error("Unknown number");
}

// The name of a type without parts: one of Mojo or one of the runtime.
export function typeName(program: Program, type: TypeId): Intrinsic | RuntimeName {
    const kind = program.types.kind(type);
    const domain = numeric(kind);
    if (domain !== null) return numberType(domain);
    if (kind.same(kindBoolean)) return intrinsicBool;
    if (kind.same(kindString)) return intrinsicString;
    if (kind.same(kindIndex)) return intrinsicUInt32;
    if (kind.same(kindError)) return runtimeFailure;
    if (kind.same(kindNever)) return intrinsicNever;
    throw new Error("A type that is not written yet");
}

// Whether a value of the type can be used again after it was moved. Then the text of the output shows no move.
export function plainType(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindIndex);
}
