# `RegExp`, `Match` and their operations.

from .fault import Failure, missing
from .position import Position


struct RegExp(Copyable):
    var steps: List[UInt32]
    var names: List[String]
    var groups: UInt32

    def __init__(out self, var steps: List[UInt32], var names: List[String], groups: UInt32):
        self.steps = steps^
        self.names = names^
        self.groups = groups


struct Match(Copyable):
    var text: String
    # Start and end of the match and of each group, in bytes, or -1.
    var ranges: List[Int32]
    var names: List[String]

    def __init__(out self, text: String, var ranges: List[Int32], var names: List[String]):
        self.text = text
        self.ranges = ranges^
        self.names = names^


struct Matches(Movable):
    """The sequence of `findAll`. It searches only when the next match is asked for."""

    var pattern: RegExp
    var text: String
    var at: Int

    def __init__(out self, pattern: RegExp, text: String):
        self.pattern = pattern.copy()
        self.text = text
        self.at = 0

    def step(mut self) -> Optional[Match]:
        missing("Matches.step")


def buildpattern(source: String, flags: String, place: StaticString) raises Failure -> RegExp:
    missing("buildpattern")


def testpattern(pattern: RegExp, text: String) -> Bool:
    missing("testpattern")


def searchpattern(pattern: RegExp, text: String) -> Optional[Match]:
    missing("searchpattern")


def searchfrom(pattern: RegExp, text: String, start: Position, place: StaticString) raises Failure -> Optional[Match]:
    missing("searchfrom")


def swapfirst(text: String, pattern: RegExp, other: String) -> String:
    missing("swapfirst")


def swapevery(text: String, pattern: RegExp, other: String) -> String:
    missing("swapevery")


def dividetext(text: String, pattern: RegExp) -> List[String]:
    missing("dividetext")


def matchtext(found: Match) -> String:
    missing("matchtext")


def matchstart(found: Match) -> Position:
    missing("matchstart")


def matchend(found: Match) -> Position:
    missing("matchend")


def grouptext(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[String]:
    missing("grouptext")


def groupstart(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[Position]:
    missing("groupstart")


def groupend(found: Match, number: UInt32, place: StaticString) raises Failure -> Optional[Position]:
    missing("groupend")


def namedtext(found: Match, name: String, place: StaticString) raises Failure -> Optional[String]:
    missing("namedtext")


def namedstart(found: Match, name: String, place: StaticString) raises Failure -> Optional[Position]:
    missing("namedstart")


def namedend(found: Match, name: String, place: StaticString) raises Failure -> Optional[Position]:
    missing("namedend")
