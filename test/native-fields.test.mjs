// Link a class even when the application never selects the field.
import assert from "node:assert/strict";
import test from "node:test";
import { placed, run } from "./support/command.mjs";

const greeter = { name: "greeter", version: "0.3.0", tsonic: "test/command/greeter" };

for (const [field, problem] of [
    ["sum: uint32;", null],
    ["private hidden: int32;", null],
    ["sum: int32;", /field Meter\.sum needs Int32 in Mojo, found UInt32/],
    ["absent: uint32;", /struct Meter has no public field absent/],
]) test("a native field declaration with " + field, () => {
    const at = placed("meter " + field.replaceAll(/[^a-z0-9]/g, "_"),
        "test/command/natives", [greeter], "src/clock.ts", text => text.replace("class Meter {", "class Meter {\n    " + field));
    const { code, errors } = run(at, "build");
    assert.equal(code, problem === null ? 0 : 1, errors);
    if (problem !== null) {
        assert.match(errors, /src\/clock\.ts:8:5 MOJO_LINK /);
        assert.match(errors, problem);
    }
});

test("a public field uses the arguments of its generic native struct", () => {
    const at = placed("public items", "test/command/types", [], "src/box.ts", text => text.replace("private items:", "items:"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

test("a field with the wrong generic argument fails at the declaration", () => {
    const at = placed("wrong items", "test/command/types", [], "src/box.ts", text => text.replace("private items: T[]", "items: T[][]"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 1, errors);
    assert.match(errors, /src\/box\.ts:2:5 MOJO_LINK .*items needs List\[List\[/);
});
