import { plainName } from "@command/output/create";

// The line printed after a build and used in a new application.
export function buildLine(output: string): string {
    const place = plainName(output) ? output : "'" + output.split("'").join("'\\''") + "'";
    return `mojo build -I ${place} ${place}/start.mojo -o app`;
}
