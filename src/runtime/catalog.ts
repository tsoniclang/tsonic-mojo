import type { ImplicitlyCopyable } from "@platform/core";

// A file of the runtime, and the one that it imports.
class RuntimeFile implements ImplicitlyCopyable {
    readonly name: string;
    readonly needs: string | null;

    constructor(name: string, needs: string | null) {
        this.name = name;
        this.needs = needs;
    }
}

// A function, a type or a constant of the runtime.
class RuntimeName implements ImplicitlyCopyable {
    readonly file: RuntimeFile;
    readonly name: string;

    constructor(file: RuntimeFile, name: string) {
        this.file = file;
        this.name = name;
    }
}

export type { RuntimeFile, RuntimeName };

const failureFile = new RuntimeFile("failure", null);
const textFile = new RuntimeFile("text", null);
const numberFile = new RuntimeFile("number", failureFile.name);

export const runtimeFailure = new RuntimeName(failureFile, "Failure");
export const runtimeReport = new RuntimeName(failureFile, "report");
export const runtimeBounds = new RuntimeName(failureFile, "bounds");
export const runtimeQuotient = new RuntimeName(numberFile, "quotient");
export const runtimeRemainder = new RuntimeName(numberFile, "remainder");
export const runtimeDivide = new RuntimeName(numberFile, "divide");
export const runtimeModulo = new RuntimeName(numberFile, "modulo");
export const runtimeRemainder32 = new RuntimeName(numberFile, "remainder32");
export const runtimeRemainder64 = new RuntimeName(numberFile, "remainder64");
export const runtimePlus = new RuntimeName(numberFile, "plus");
export const runtimeMinus = new RuntimeName(numberFile, "minus");
export const runtimeTimes = new RuntimeName(numberFile, "times");
export const runtimeNegative = new RuntimeName(numberFile, "negative");
export const runtimeDivideChecked = new RuntimeName(numberFile, "dividechecked");
export const runtimeLeft = new RuntimeName(numberFile, "left");
export const runtimeRight = new RuntimeName(numberFile, "right");
export const runtimeLeftChecked = new RuntimeName(numberFile, "leftchecked");
export const runtimeNarrow = new RuntimeName(numberFile, "narrow");
export const runtimeWhole = new RuntimeName(numberFile, "whole");
export const runtimeNan32 = new RuntimeName(numberFile, "nan32");
export const runtimeNan64 = new RuntimeName(numberFile, "nan64");
export const runtimeInfinity32 = new RuntimeName(numberFile, "infinity32");
export const runtimeInfinity64 = new RuntimeName(numberFile, "infinity64");

export const runtimeJoin = new RuntimeName(textFile, "join");
export const runtimePiece = new RuntimeName(textFile, "piece");
export const runtimeDigits = new RuntimeName(textFile, "digits");
export const runtimeTruth = new RuntimeName(textFile, "truth");
