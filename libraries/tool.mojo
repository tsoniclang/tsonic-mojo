# Structure only: every function except `searched` is a stub.
# Owns: what `tool.ts` declares, for the finished command.
# Design: LLD 06 section 1. It does the same as `tool.mjs`; the types are those of LLD 06 section 5, so a list of texts is `List[String]`.
# Steps: 1. `version` and `documentation` with `std.subprocess.run`; 2. `contentOf`: files in the order of their names; 3. `program` and
# `runtime` from the place of the program; 4. `input`: the type of `@platform/input` for this target.
# Proved by: the finished command in test/command.test.mjs, slice 11.
from std.os.path import exists


def program() raises -> String:
    raise Error("This target does not have it yet: tool.program")


def runtime() raises -> String:
    raise Error("This target does not have it yet: tool.runtime")


def version(folder: String) raises -> String:
    raise Error("This target does not have it yet: tool.version")


def searched(folder: String) raises -> List[String]:
    var path = folder + "/.pixi/envs/default/lib/mojo"
    if exists(path):
        return [path]
    return []


def documentation(folder: String, path: String) raises -> String:
    raise Error("This target does not have it yet: tool.documentation")


def contentOf(path: String) raises -> String:
    raise Error("This target does not have it yet: tool.contentOf")
