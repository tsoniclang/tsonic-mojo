// Stands in front of the two functions of Mojo's runtime that allocate and free, and counts.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>

static long made, open_blocks;

void *KGEN_CompilerRT_AlignedAlloc(size_t alignment, size_t size) {
    static void *(*next)(size_t, size_t);
    if (!next) next = (void *(*)(size_t, size_t))dlsym(RTLD_NEXT, "KGEN_CompilerRT_AlignedAlloc");
    __sync_fetch_and_add(&made, 1);
    __sync_fetch_and_add(&open_blocks, 1);
    return next(alignment, size);
}

void KGEN_CompilerRT_AlignedFree(void *block) {
    static void (*next)(void *);
    if (!next) next = (void (*)(void *))dlsym(RTLD_NEXT, "KGEN_CompilerRT_AlignedFree");
    if (block) __sync_fetch_and_sub(&open_blocks, 1);
    next(block);
}

long tsonic_blocks_made(void) { return made; }
long tsonic_blocks_open(void) { return open_blocks; }

// The last line of the error output, if it is asked for.
__attribute__((destructor)) static void report(void) {
    if (getenv("TSONIC_BLOCKS")) fprintf(stderr, "blocks %ld\n", open_blocks);
}

// The optimizer does not know that this is the same number.
long tsonic_unknown(long value) { return value; }
