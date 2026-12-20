---
title: "C Build Pipeline: cl.exe, link.exe, and the CRT Startup"
description: "What the preprocessor, compiler, and linker each produce, how to drive them with cl.exe, and what the C runtime does before and after your main function runs."
slug: c-build-pipeline-cl-link-and-crt-startup
category: c-toolchain
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:38:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "C Introduction and Compile/Link"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/AJmYwzz48ilWFTk6t9ecX0CLn8V"
    accessed: "2026-12-17"
corrections: []
---

`main` is where your code begins, not where the program begins. Between the operating system and `main` sits a chain of tools and a runtime startup routine. The notes explain that chain with a whiteboard and MSVC commands, but the command line has a typo, the whiteboard labels the preprocessing output incorrectly, and the claim about `/O2` selecting Release is wrong. This article keeps the useful map and corrects those points. The earlier Visual Studio setup article covers the IDE and shortcuts; this one stays with the command line and the runtime.

## The pipeline the whiteboard shows

The embedded whiteboard draws four boxes:

```
*.h, *.c  --preprocess-->  *.h, *.c  --compile-->  *.obj  --link-->  executable
```

with a note under preprocessing listing macros, preprocessor directives, and include directives.

The stages and arrows are right. The second box is not. Preprocessing produces a **preprocessed translation unit**, conventionally a `.i` file, not another pair of `.h` and `.c` files. Headers are not compiled separately: their text is inserted into the source file that includes them, and the resulting translation unit is what the compiler sees. MSVC writes that file when you use `/P`:

```
cl /c /P hello.c        -> hello.i
```

In a test build `/c /P` produced `hello.i` and no object file. The `.obj` is produced by the next stage, and the linker combines object files and libraries into the executable.

- **Compiler**: translates one translation unit into an object file containing machine code, data, and relocation information.
- **Linker**: resolves references between object files, pulls in library code, applies the platform's executable format, and writes the final file.

## From the command line

The notes open with:

```
Cl /02 /Fe:hello.exe hello.cpp
```

`/02` is a typo. MSVC's optimization switch is `/O2` — letter O, digit 2 — which optimises for speed. In a test build `/02` produced `D9002: ignoring unknown option '/02'`; the build still succeeded, but with no optimisation requested. `/Fe:hello.exe` sets the output executable name and works as written.

`/O2` does **not** mean "compile a Release build", and omitting it does not mean "Debug". Debug and Release are project configurations that set several switches at once: `/Od` or `/O2`, `/Zi` for debug information, `/D_DEBUG`, runtime library choice, and more. `cl.exe` has no notion of a named configuration. A plain `cl hello.c` gives you no optimisation and no debug information.

The separate steps are correct:

```
cl /c /W3 /WX hello.c    -> hello.obj
link hello.obj           -> hello.exe
```

`/c` compiles without linking. `/W3` sets a warning level; `/WX` turns warnings into errors. `link.exe` needs the library and SDK paths set, which the Visual Studio developer command prompt provides.

## Environment variables

The notes describe `PATH`, `INCLUDE`, and `LIB`, and say `where cl` shows which compiler is in use. That is the right model. What happens when you set them is:

- `PATH` is searched for `cl.exe` and `link.exe`.
- `INCLUDE` is searched for headers requested with `#include <...>`.
- `LIB` is searched for `.lib` files used by the linker.

The notes point at VC6.0 directories. VC6.0 is from 1998 and is not a useful target for new code. For MSVC 14.39, open a "Developer Command Prompt for VS 2022", or run `VsDevCmd.bat` / `vcvars64.bat` from an existing shell, to set all three consistently. Keep one compiler per shell: mixing headers from one toolset with libraries from another produces confusing link errors.

## Reading the demo program critically

```c
#include <stdio.h>

int main(int argc, char **argv)
{
    int nTest = 3.14f;
    printf("hello world\r\n");
    return 0;
}
```

Two details deserve a warning:

- `int nTest = 3.14f;` discards the fraction. MSVC 14.39 with `/W4` reports `C4244: conversion from 'float' to 'int', possible loss of data`, plus `C4189` because `nTest` is never used. If you meant 3, write 3.
- `"hello world\r\n"` contains an explicit carriage return and newline. In Windows text mode, `\n` is translated to `\r\n`, so this can emit `\r\r\n`. Write `"hello world\n"` and let the runtime handle the line ending.

The commented `#include<test.txt>` and `#include"test.txt"` show the search rule: angle brackets search implementation directories first; quotes search the including file's directory first. The extension does not matter; the preprocessor inserts text.

`system("pause")` is a Windows command-shell call, not C. It keeps a console window open when you double-click an executable, but it adds a process and is not portable.

## The real entry point

The notes are right that `main` is not the first function called. The C runtime startup — `mainCRTStartup` in the CRT sources — runs before it. The steps the notes list are broadly correct:

1. Initialise the heap and the runtime's internal state.
2. Initialise global and static objects.
3. Set up the floating-point environment.
4. Parse the command line into `argc` and `argv`.
5. Initialise the standard streams: `stdin` (keyboard by default), `stdout` and `stderr` (console by default).
6. Call `main`.
7. Pass `main`'s return value to `exit`, which flushes streams, runs `atexit` handlers, and returns the status to the operating system.

`return 0` from `main` is equivalent to `exit(0)`. A nonzero status conventionally signals failure; the meaning of particular nonzero values is a program convention. The operating system sees the status, not the C source text.

`stdout` and `stderr` are separate streams. Redirecting `>` or `>>` on the command line changes where `stdout` goes: `>` creates or truncates the file, `>>` appends. `hello.exe >>out.txt` therefore appends; use `>` if you want a fresh file. Errors written to `stderr` still go to the console unless you redirect it separately with `2>`.

`printf` returns an `int`: the number of characters written, or a negative value on failure. It is not the number of arguments and not the number of format specifiers. `printf("abc")` returned 3 in a test build.

## Documentation and naming

The notes' checklist for reading MSDN is sensible: overview, header and platform support, library, return value, parameters, remarks, examples, and related functions. The same structure works on [Microsoft Learn](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/crt-alphabetical-function-reference).

The last lines of the notes — Linux `name_file`, lower camel case `nStartName`, upper camel case `StartName` — are naming conventions, not compiler rules. Pick the convention of the codebase. The C library itself uses lowercase names such as `printf`; Hungarian prefixes such as `n` and `sz` are common in Windows C code.

## Checklist

- The pipeline is source → preprocess → translation unit → object file → executable.
- `/O2` is optimisation; Debug and Release are configurations, not single switches.
- `/c /P` writes a `.i` file; `/c` alone writes an `.obj`.
- Set `PATH`, `INCLUDE`, and `LIB` with one VS toolset, then verify with `where cl`.
- Write `\n` in text-mode strings and let the runtime translate it.
- `main` returns a status to the C runtime, which flushes and exits; `stdout` and `stderr` redirect separately.
