# The private files of either command live beside the directory of its executable.
from std.os.path import dirname, join, realpath
from std.pathlib import Path


def directory(command: String, name: String) raises -> String:
    return join(dirname(dirname(realpath("/proc/self/exe"))), "share", command, name)


def versionof(command: String) raises -> String:
    return String(command, " ", Path(directory(command, "version")).read_text().strip())
