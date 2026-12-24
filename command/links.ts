// The functions behind the declarations without a body, as links of the backend.
// Structure only: a function in a native file is refused.
// Not here: which functions are used and whether each has one link (`src/selection/links`).
// Design: LLD 07 section 4, LLD 06 sections 7 and 8. Follow command/links.ts of tsonic-js. Different in Mojo: a native file is a module of the
// package `tsonic_native.<package>`, with `_` in place of `/` in its name.
// Steps: 1. `nativeModule`: the name, and two files that get one name; 2. `linkFunction` with this module and `site.name`; 3. the file in the output
// with a link to it (`output.link` gives the folder of the package); 4. `src/selection/native`; 5. methods of declared classes.
// Proved by: test/command.test.mjs, a package with `clock.ts` and `clock.mojo`.
import { List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/program";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Plan } from "@command/project/plan";
import { existsSync } from "node:fs";
import { ExternalSite, externals, linkFunction } from "../src/index";
import { MojoOptions } from "../src/selection/options";
import { Reader } from "../libraries/describe";

const code = "MOJO_LINK";

export function link(program: Program, plan: Plan, options: mut<MojoOptions>, reader: Reader, output: mut<Output>): void {
    for (const row of reader.links) linkFunction(options, row.id, row.module, row.name);
    const sites = externals(program);
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        const path = plan.native(site.instance, site.source);
        if (path !== null) refuse(site, path, output);
    }
}

function refuse(site: ExternalSite, path: string, output: mut<Output>): void {
    if (existsSync(path)) output.refuse("MOJO_UNSUPPORTED", `This target cannot call ${site.name} in ${shown(path)} yet.`);
    else output.refuse(code, `There is no native file ${shown(path)} for ${site.name}.`);
}
