// The rows of the reader as calls of the answer.
// Structure only: the comparison of the native files with their declarations and the version of Mojo are missing.
// Not here: reading a package (`libraries/describe`).
// Design: LLD 07 section 4, LLD 06 section 8. Follow command/describe.ts of tsonic-js. Different in Mojo: the reader is written in Tsonic, so its
// rows are classes and no steps with words.
// Steps: 1. another version than `pinned`: `answer.missing` with both versions, later the code MOJO_VERSION; 2. the native files of each package,
// read once with `mojo doc`; 3. types that another module describes: `refer` and `pass`.
// Proved by: test/command.test.mjs, test/libraries.test.mjs.
import { Answer } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import { DescribedItem, DescribedMember, DescribedModule, NotFound, Reader } from "../libraries/describe";

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    let known = new Set<string>();
    for (let row: uint32 = 0; row < question.uses.count; row += 1) {
        const use: borrow<Use> = question.uses[row];
        const found = reader.read(use.folder, use.specifier, use.names);
        if (is<NotFound>(found)) {
            answer.missing(row, found.reason);
            continue;
        }
        if (known.add(`${found.instance}/${found.module}`)) module(found, answer);
        answer.found(row, found.instance, found.module);
    }
}

function module(row: DescribedModule, answer: mut<Answer>): void {
    answer.module(row.instance, row.module, row.module, row.content);
    for (const item of row.items) declare(item, answer);
    for (const left of row.omissions) answer.omit(left.id, left.owner, left.name, left.reason);
}

function declare(item: DescribedItem, answer: mut<Answer>): void {
    if (item.type) answer.type(item.own.id, item.name, item.own.native, item.own.text);
    else answer.item(item.own.id, item.name, item.own.native, item.own.text);
    state(item.own, answer);
    for (const member of item.members) {
        answer.member(member.id, member.native, member.text);
        state(member, answer);
    }
}

function state(row: DescribedMember, answer: mut<Answer>): void {
    for (const fact of row.facts) answer.fact(row.id, fact.subject, fact.position, fact.name, fact.value);
}
