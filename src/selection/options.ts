import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { mut, uint32 } from "@platform/core";
import type { Entry } from "@program/boundary";
import { SuppliedLinks } from "./links.js";

// What the caller selects. For an application the list of entries is empty.
export class MojoOptions {
    entries: IdList<Entry>;
    links: SuppliedLinks;

    constructor() {
        this.entries = new IdList<Entry>();
        this.links = new SuppliedLinks();
    }

    select(this: mut<MojoOptions>, entry: uint32): void { this.entries.append(new Id<Entry>(entry)); }
}
