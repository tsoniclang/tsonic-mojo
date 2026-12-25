# The tables of Unicode against single characters, and counts against those of the standard.

from std.sys import exit

from tsonic_runtime.unicode import casedcode, foldcode, ignorablecode, lowercode, propertyset, uppercode, whitespace


def check(right: Bool, what: String, mut wrong: Int):
    if not right:
        print("wrong:", what)
        wrong += 1


def changes(code: UInt32, upper: Bool) -> String:
    var codes = List[UInt32]()
    if upper:
        uppercode(code, codes)
    else:
        lowercode(code, codes)
    var text = String()
    for other in codes:
        text += String(other) + " "
    return text


def main():
    var wrong = 0
    var spaces = 0
    var letters = 0
    var greek = 0
    var upper = propertyset(0, "Lu").value()
    var script = propertyset(2, "Greek").value()
    for number in range(0x110000):
        var code = UInt32(number)
        spaces += Int(whitespace(code))
        letters += Int(upper.has(code))
        greek += Int(script.has(code))
    check(spaces == 25, "white space", wrong)
    check(letters == 1886, "upper case letters", wrong)
    check(greek == 518, "Greek", wrong)
    check(changes(97, True) == "65 " and changes(65, False) == "97 " and changes(48, True) == "48 ", "simple cases", wrong)
    check(changes(0xDF, True) == "83 83 " and changes(0x130, False) == "105 775 ", "several characters", wrong)
    check(foldcode(0x212A) == foldcode(107) and foldcode(75) == foldcode(107) and foldcode(48) == 48, "folding", wrong)
    check(casedcode(65) and not casedcode(48) and ignorablecode(39) and not ignorablecode(65), "for the final sigma", wrong)
    print(7 - wrong, "of 7 groups are right")
    if wrong > 0:
        exit(1)
