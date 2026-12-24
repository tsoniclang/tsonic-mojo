import type { ImplicitlyCopyable } from "@platform/core";

class RuntimeFile implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: RuntimeFile): boolean { return this.name === other.name; }
}

// A function, a type or a constant of the runtime.
class RuntimeName implements ImplicitlyCopyable {
    readonly file: RuntimeFile;
    readonly name: string;
    // Whether it has a body. A program that needs another one is refused.
    readonly written: boolean;

    constructor(file: RuntimeFile, name: string, written: boolean) {
        this.file = file;
        this.name = name;
        this.written = written;
    }
}

export type { RuntimeFile, RuntimeName };

const faultFile = new RuntimeFile("fault");
const numberFile = new RuntimeFile("number");
const numberTextFile = new RuntimeFile("number_text");
const textFile = new RuntimeFile("text");
const positionFile = new RuntimeFile("position");
const blockFile = new RuntimeFile("block");
const placeFile = new RuntimeFile("place");
const listFile = new RuntimeFile("list");
const sliceFile = new RuntimeFile("slice");
const mapFile = new RuntimeFile("map");
const functionFile = new RuntimeFile("function");
const viewFile = new RuntimeFile("view");
const sharedFile = new RuntimeFile("shared");
const mutexFile = new RuntimeFile("mutex");
const loopFile = new RuntimeFile("loop");
const taskFile = new RuntimeFile("task");
const sequenceFile = new RuntimeFile("sequence");
const unknownFile = new RuntimeFile("unknown");
const patternFile = new RuntimeFile("pattern");

export const runtimeFailure = new RuntimeName(faultFile, "Failure", true);
export const runtimeBounds = new RuntimeName(faultFile, "bounds", true);
export const runtimeReport = new RuntimeName(faultFile, "report", true);

export const runtimeNan32 = new RuntimeName(numberFile, "nan32", true);
export const runtimeNan64 = new RuntimeName(numberFile, "nan64", true);
export const runtimeInfinity32 = new RuntimeName(numberFile, "infinity32", true);
export const runtimeInfinity64 = new RuntimeName(numberFile, "infinity64", true);
export const runtimeMagnitude = new RuntimeName(numberFile, "magnitude", true);
export const runtimeUnsigned = new RuntimeName(numberFile, "unsigned", true);
export const runtimeQuotient = new RuntimeName(numberFile, "quotient", true);
export const runtimeRemainder = new RuntimeName(numberFile, "remainder", true);
export const runtimeDivide = new RuntimeName(numberFile, "divide", true);
export const runtimeModulo = new RuntimeName(numberFile, "modulo", true);
export const runtimeRemainder32 = new RuntimeName(numberFile, "remainder32", true);
export const runtimeRemainder64 = new RuntimeName(numberFile, "remainder64", true);
export const runtimePlus = new RuntimeName(numberFile, "plus", true);
export const runtimeMinus = new RuntimeName(numberFile, "minus", true);
export const runtimeTimes = new RuntimeName(numberFile, "times", true);
export const runtimeNegative = new RuntimeName(numberFile, "negative", true);
export const runtimeDivideChecked = new RuntimeName(numberFile, "dividechecked", true);
export const runtimeLeft = new RuntimeName(numberFile, "left", true);
export const runtimeRight = new RuntimeName(numberFile, "right", true);
export const runtimeLeftChecked = new RuntimeName(numberFile, "leftchecked", true);
export const runtimeNarrow = new RuntimeName(numberFile, "narrow", true);
export const runtimeWhole = new RuntimeName(numberFile, "whole", true);

export const runtimeTextof32 = new RuntimeName(numberTextFile, "textof32", false);
export const runtimeTextof64 = new RuntimeName(numberTextFile, "textof64", false);
export const runtimeParsenumber = new RuntimeName(numberTextFile, "parsenumber", false);

export const runtimePiece = new RuntimeName(textFile, "piece", true);
export const runtimeDigits = new RuntimeName(textFile, "digits", true);
export const runtimeTruth = new RuntimeName(textFile, "truth", true);
export const runtimeJoin = new RuntimeName(textFile, "join", true);
export const runtimeJointexts = new RuntimeName(textFile, "jointexts", true);
export const runtimeComparetexts = new RuntimeName(textFile, "comparetexts", true);
export const runtimeContainstext = new RuntimeName(textFile, "containstext", true);
export const runtimeStartstext = new RuntimeName(textFile, "startstext", true);
export const runtimeEndstext = new RuntimeName(textFile, "endstext", true);
export const runtimeCountbytes = new RuntimeName(textFile, "countbytes", true);
export const runtimeCountcharacters = new RuntimeName(textFile, "countcharacters", true);
export const runtimeCharacterat = new RuntimeName(textFile, "characterat", true);
export const runtimeCharacterwidth = new RuntimeName(textFile, "characterwidth", true);
export const runtimeTrimtext = new RuntimeName(textFile, "trimtext", false);
export const runtimeUppertext = new RuntimeName(textFile, "uppertext", false);
export const runtimeLowertext = new RuntimeName(textFile, "lowertext", false);
export const runtimeSplittext = new RuntimeName(textFile, "splittext", true);
export const runtimeReplacefirst = new RuntimeName(textFile, "replacefirst", false);
export const runtimeReplaceevery = new RuntimeName(textFile, "replaceevery", false);
export const runtimeTextbytes = new RuntimeName(textFile, "textbytes", true);
export const runtimeTextfrombytes = new RuntimeName(textFile, "textfrombytes", false);
export const runtimeTextfromcode = new RuntimeName(textFile, "textfromcode", true);

export const runtimePosition = new RuntimeName(positionFile, "Position", true);
export const runtimeSameplace = new RuntimeName(positionFile, "sameplace", true);
export const runtimeCompareplaces = new RuntimeName(positionFile, "compareplaces", true);
export const runtimeTextstart = new RuntimeName(positionFile, "textstart", true);
export const runtimeTextend = new RuntimeName(positionFile, "textend", true);
export const runtimeFindplace = new RuntimeName(positionFile, "findplace", true);
export const runtimeFindplacefrom = new RuntimeName(positionFile, "findplacefrom", true);
export const runtimeFindlastplace = new RuntimeName(positionFile, "findlastplace", true);
export const runtimeSlicefrom = new RuntimeName(positionFile, "slicefrom", true);
export const runtimeSliceto = new RuntimeName(positionFile, "sliceto", true);
export const runtimeOffset16 = new RuntimeName(positionFile, "offset16", true);
export const runtimePlace16 = new RuntimeName(positionFile, "place16", true);
export const runtimeAfterpart = new RuntimeName(positionFile, "afterpart", true);
export const runtimeNextplace = new RuntimeName(positionFile, "nextplace", true);
export const runtimePreviousplace = new RuntimeName(positionFile, "previousplace", true);
export const runtimeCodeatplace = new RuntimeName(positionFile, "codeatplace", true);

export const runtimeAddress = new RuntimeName(blockFile, "Address", true);
export const runtimeMakeblock = new RuntimeName(blockFile, "makeblock", true);
export const runtimeFreeblock = new RuntimeName(blockFile, "freeblock", true);
export const runtimeBox = new RuntimeName(blockFile, "Box", true);
export const runtimeReleases = new RuntimeName(blockFile, "Releases", true);

export const runtimeLend = new RuntimeName(placeFile, "lend", true);
export const runtimeLendmut = new RuntimeName(placeFile, "lendmut", true);
export const runtimeLendstate = new RuntimeName(placeFile, "lendstate", true);
export const runtimeWeaken = new RuntimeName(placeFile, "weaken", true);
export const runtimeLendmaybe = new RuntimeName(placeFile, "lendmaybe", true);
export const runtimeUnionLoan = new RuntimeName(placeFile, "UnionLoan", true);
export const runtimeArmloan = new RuntimeName(placeFile, "armloan", true);
export const runtimeArmnumber = new RuntimeName(placeFile, "armnumber", true);
export const runtimeLoanarm = new RuntimeName(placeFile, "loanarm", true);
export const runtimeLoannumber = new RuntimeName(placeFile, "loannumber", true);
export const runtimeUnionarm = new RuntimeName(placeFile, "unionarm", true);
export const runtimePutarm = new RuntimeName(placeFile, "putarm", true);
export const runtimeDroparm = new RuntimeName(placeFile, "droparm", true);
export const runtimeTakefrom = new RuntimeName(placeFile, "takefrom", true);
export const runtimeFillplace = new RuntimeName(placeFile, "fillplace", true);
export const runtimeExchangeplace = new RuntimeName(placeFile, "exchangeplace", true);
export const runtimeTakeOption = new RuntimeName(placeFile, "takeoption", true);
export const runtimeForget = new RuntimeName(placeFile, "forget", true);
export const runtimeOnwards = new RuntimeName(placeFile, "onwards", true);
export const runtimeWhich = new RuntimeName(placeFile, "Which", true);
export const runtimeSpace = new RuntimeName(placeFile, "Space", true);
export const runtimePlanned = new RuntimeName(placeFile, "Planned", true);
export const runtimeReleasemaybe = new RuntimeName(placeFile, "releasemaybe", true);
export const runtimeReleaselist = new RuntimeName(placeFile, "releaselist", true);
export const runtimeReleasearray = new RuntimeName(placeFile, "releasearray", true);
export const runtimeWideLoan = new RuntimeName(placeFile, "WideLoan", true);
export const runtimeWidearm = new RuntimeName(placeFile, "widearm", true);
export const runtimeLoanwide = new RuntimeName(placeFile, "loanwide", true);

export const runtimePoplast = new RuntimeName(listFile, "poplast", true);
export const runtimeRemoveat = new RuntimeName(listFile, "removeat", true);
export const runtimeClearplanned = new RuntimeName(listFile, "clearplanned", true);
export const runtimeShrinkplanned = new RuntimeName(listFile, "shrinkplanned", true);
export const runtimeResizelist = new RuntimeName(listFile, "resizelist", true);
export const runtimeResizeplanned = new RuntimeName(listFile, "resizeplanned", true);
export const runtimeTakeelement = new RuntimeName(listFile, "takeelement", true);
export const runtimeSkippedof = new RuntimeName(listFile, "skippedof", true);
export const runtimeTailof = new RuntimeName(listFile, "tailof", true);
export const runtimeSpentlist = new RuntimeName(listFile, "spentlist", true);

export const runtimePartof = new RuntimeName(sliceFile, "partof", true);
export const runtimePartfrom = new RuntimeName(sliceFile, "partfrom", true);
export const runtimeSplitcheck = new RuntimeName(sliceFile, "splitcheck", true);
export const runtimeFirstpart = new RuntimeName(sliceFile, "firstpart", true);
export const runtimeSecondpart = new RuntimeName(sliceFile, "secondpart", true);
export const runtimeExchangeat = new RuntimeName(sliceFile, "exchangeat", true);

export const runtimeOrderedMap = new RuntimeName(mapFile, "OrderedMap", true);
export const runtimeNeedentry = new RuntimeName(mapFile, "needentry", true);
export const runtimeGetcopy = new RuntimeName(mapFile, "getcopy", true);
export const runtimePutentry = new RuntimeName(mapFile, "putentry", true);
export const runtimePutplanned = new RuntimeName(mapFile, "putplanned", true);
export const runtimeClearentries = new RuntimeName(mapFile, "clearentries", true);
export const runtimeClearmap = new RuntimeName(mapFile, "clearmap", true);
export const runtimeReleasemap = new RuntimeName(mapFile, "releasemap", true);
export const runtimePresent = new RuntimeName(mapFile, "Present", true);
export const runtimeIncludekey = new RuntimeName(mapFile, "includekey", true);
export const runtimeExcludekey = new RuntimeName(mapFile, "excludekey", true);

export const runtimeHead = new RuntimeName(functionFile, "Head", true);
export const runtimeNohead = new RuntimeName(functionFile, "nohead", true);
export const runtimeFunction = new RuntimeName(functionFile, "Function", true);
export const runtimeFunctionLoan = new RuntimeName(functionFile, "FunctionLoan", true);
export const runtimeKnown = new RuntimeName(functionFile, "known", true);
export const runtimeKnownmut = new RuntimeName(functionFile, "knownmut", true);

export const runtimeView = new RuntimeName(viewFile, "View", true);
export const runtimeViewLoan = new RuntimeName(viewFile, "ViewLoan", true);
export const runtimeObjectof = new RuntimeName(viewFile, "objectof", true);
export const runtimeSeen = new RuntimeName(viewFile, "seen", true);

export const runtimeShared = new RuntimeName(sharedFile, "Shared", false);
export const runtimeWeak = new RuntimeName(sharedFile, "Weak", true);
export const runtimeSharedvalue = new RuntimeName(sharedFile, "sharedvalue", false);
export const runtimeShareagain = new RuntimeName(sharedFile, "shareagain", false);
export const runtimeWeakof = new RuntimeName(sharedFile, "weakof", false);
export const runtimeWeakagain = new RuntimeName(sharedFile, "weakagain", false);
export const runtimeUpgradeweak = new RuntimeName(sharedFile, "upgradeweak", false);
export const runtimeDropshared = new RuntimeName(sharedFile, "dropshared", false);
export const runtimeReleaseshared = new RuntimeName(sharedFile, "releaseshared", false);
export const runtimeDropweak = new RuntimeName(sharedFile, "dropweak", false);

export const runtimeMutex = new RuntimeName(mutexFile, "Mutex", true);
export const runtimeGuard = new RuntimeName(mutexFile, "Guard", false);
export const runtimeLockmutex = new RuntimeName(mutexFile, "lockmutex", false);

export const runtimeLoop = new RuntimeName(loopFile, "Loop", true);

export const runtimePending = new RuntimeName(taskFile, "Pending", true);

export const runtimeSequence = new RuntimeName(sequenceFile, "Sequence", false);
export const runtimeAsyncSequence = new RuntimeName(sequenceFile, "AsyncSequence", false);

export const runtimeUnknown = new RuntimeName(unknownFile, "Unknown", true);
export const runtimeAbsentvalue = new RuntimeName(unknownFile, "absentvalue", false);
export const runtimeTruthvalue = new RuntimeName(unknownFile, "truthvalue", false);
export const runtimeTextvalue = new RuntimeName(unknownFile, "textvalue", false);
export const runtimeNumbervalue = new RuntimeName(unknownFile, "numbervalue", false);
export const runtimeUnknowntext = new RuntimeName(unknownFile, "unknowntext", false);
export const runtimeUnknowntruth = new RuntimeName(unknownFile, "unknowntruth", false);
export const runtimeUnknownnumber = new RuntimeName(unknownFile, "unknownnumber", false);
export const runtimeUnknownabsent = new RuntimeName(unknownFile, "unknownabsent", false);

export const runtimeRegExp = new RuntimeName(patternFile, "RegExp", true);
export const runtimeMatch = new RuntimeName(patternFile, "Match", true);
export const runtimeMatches = new RuntimeName(patternFile, "Matches", false);
export const runtimeBuildpattern = new RuntimeName(patternFile, "buildpattern", false);
export const runtimeTestpattern = new RuntimeName(patternFile, "testpattern", false);
export const runtimeSearchpattern = new RuntimeName(patternFile, "searchpattern", false);
export const runtimeSearchfrom = new RuntimeName(patternFile, "searchfrom", false);
export const runtimeSwapfirst = new RuntimeName(patternFile, "swapfirst", false);
export const runtimeSwapevery = new RuntimeName(patternFile, "swapevery", false);
export const runtimeDividetext = new RuntimeName(patternFile, "dividetext", false);
export const runtimeMatchtext = new RuntimeName(patternFile, "matchtext", false);
export const runtimeMatchstart = new RuntimeName(patternFile, "matchstart", false);
export const runtimeMatchend = new RuntimeName(patternFile, "matchend", false);
export const runtimeGrouptext = new RuntimeName(patternFile, "grouptext", false);
export const runtimeGroupstart = new RuntimeName(patternFile, "groupstart", false);
export const runtimeGroupend = new RuntimeName(patternFile, "groupend", false);
export const runtimeNamedtext = new RuntimeName(patternFile, "namedtext", false);
export const runtimeNamedstart = new RuntimeName(patternFile, "namedstart", false);
export const runtimeNamedend = new RuntimeName(patternFile, "namedend", false);

// All files that a file imports, directly or through others, with a blank between them. A test compares this with the files.
export function filesFor(file: RuntimeFile): string {
    if (file.same(numberFile)) return "fault";
    if (file.same(numberTextFile)) return "fault";
    if (file.same(textFile)) return "fault";
    if (file.same(positionFile)) return "fault text";
    if (file.same(blockFile)) return "fault";
    if (file.same(listFile)) return "fault place";
    if (file.same(sliceFile)) return "fault place";
    if (file.same(mapFile)) return "fault place";
    if (file.same(functionFile)) return "fault inbox loop place poller pool task";
    if (file.same(viewFile)) return "fault function inbox loop place poller pool task";
    if (file.same(sharedFile)) return "fault place";
    if (file.same(mutexFile)) return "fault place";
    if (file.same(loopFile)) return "fault inbox poller pool task";
    if (file.same(taskFile)) return "fault inbox loop poller pool";
    if (file.same(sequenceFile)) return "fault inbox loop poller pool task";
    if (file.same(unknownFile)) return "fault";
    if (file.same(patternFile)) return "fault position text";
    return "";
}
