---
title: "A Visual Studio Setup You Will Not Fight Later"
description: "How to create a C project in VS2022, the shortcuts worth memorizing, and what actually happens between your .c file and a running executable."
slug: visual-studio-c-project-setup
category: c-toolchain
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T15:20:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Types of Arithmetic Data"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mv1GwxxyniVIx8knmckc7ZYcnzb"
    accessed: "2026-12-14"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: console subsystem and launch behavior, extension and Compile As rules, shortcut applicability, F5 versus Ctrl+F5, comment replacement phase, and block-scope lifetime in the debugger."
---

A C build fails in two different places. The compiler rejects code it cannot translate; the linker rejects a set of object files it cannot combine. When the build fails, the first question is which of the two is complaining, because the fix is different and the error message is useless until you know the stage that produced it.

This note covers the minimum you need to work with Visual Studio 2022 without guessing. For the language and library, the references worth keeping open are the [ISO C standard](https://www.iso.org/standard/82075.html), the [Microsoft C language documentation](https://learn.microsoft.com/en-us/cpp/c-language/c-language-reference), and [cppreference](https://en.cppreference.com/w/c), which tracks the current standard and is easiest to search.

## IDE

IDE stands for Integrated Development Environment. The name describes a bundle, not a feature: editor, compiler driver, debugger, and project system in one window. In this series the compiler is MSVC, shipped with Visual Studio 2022.

You can build C with a text editor and a command line. The IDE is a convenience, and it is worth knowing which part of it you are actually using, because each part can be replaced independently.

## Creating the project

Two words come up immediately and are often confused. A **solution** is a container. A **project** is a build target inside it. One solution can hold several projects that reference each other.

1. Create a solution. Visual Studio offers to create a project at the same time; take that offer.
2. Choose the **Windows Console Application** template. It sets the linker subsystem to console (`/SUBSYSTEM:CONSOLE`), which selects the console startup code and the `main` entry point. Whether a console window appears depends on how the program is started: launched from a terminal, it inherits that terminal; double-clicked in Explorer, Windows creates one for it. The subsystem also does not forbid GUI code; it only decides how the process starts.
3. The template adds a `.cpp` file. Delete it, then right-click the project in Solution Explorer, choose **Add → New Item**, and create `test.c`.

The `.c` extension matters. By default MSVC compiles `.c` as C and `.cpp` as C++. If you leave the template file in place and write C in it, you get C++ semantics — different rules for implicit conversions, different treatment of `void*`, and name mangling in the linker. Two things can override the default: renaming a file does not change an explicit **Compile As** setting on that file, and `/Tp` forces a file to be compiled as C++ regardless of its extension. If the compiler is treating your `.c` file as C++, check the per-file properties for **C/C++ → Advanced → Compile As**.

## Shortcuts

These are the ones worth muscle memory. Shortcuts depend on the keyboard scheme and on how the editor is configured, so check **Tools → Options → Environment → Keyboard** when one does not match.

| Key | Action |
| --- | --- |
| `Ctrl+Shift+B` | Build solution (default) |
| `F5` | Start debugging |
| `Ctrl+F5` | Start without debugging |
| `F9` | Toggle breakpoint on the current line |
| `F10` | Step over |
| `F11` | Step into |
| `Ctrl+K, Ctrl+C` | Comment the selection |
| `Ctrl+K, Ctrl+U` | Uncomment the selection |
| `Ctrl+T` | Go to symbol or file by name |

Some setups bind **Build Solution** to `F6`. That is not the default; if `F6` does nothing on your machine, use `Ctrl+Shift+B`.

For comments, `Ctrl+K, Ctrl+C` and `Ctrl+K, Ctrl+U` work across Visual Studio versions. `Ctrl+/` also toggles line comments in current releases, but its behavior depends on the version and on the editor keymap, so it is not a shortcut to count on in older or customized installations.

The difference between `F5` and `Ctrl+F5` is whether a debugger is attached, not which build configuration runs. `F5` attaches the debugger before the process starts, which is why breakpoints work and why the program pauses on an unhandled exception. `Ctrl+F5` runs the binary with no debugger attached. Both run whichever configuration is selected in the toolbar; switching between Debug and Release is a separate choice.

A bug that reproduces under `F5` and vanishes under `Ctrl+F5` has several possible causes. Debug and Release builds are separate binaries with different optimization and different runtime checks, and one common source of difference is the stack fill: with `/RTCs` (Debug's default runtime checks), uninitialized local variables hold a recognizable fill pattern. To isolate the cause, first confirm both runs used the same configuration, then compare the compiler options, and then look at timing and environment, since code that reads uninitialized memory or races between threads behaves differently as soon as anything changes.

`F10` and `F11` differ by one thing: whether a call on the current line is entered. `F10` runs the whole call and stops on the next line. `F11` goes inside. When you step into something and land in a library header you did not want to read, `Shift+F11` steps out.

## Comment syntax

```c
// single line comment

/*
   block comment
   spans multiple lines
*/
```

`Ctrl+K, Ctrl+C` comments the selected lines and `Ctrl+K, Ctrl+U` removes the comment. Both work line by line: the commands prefix each line with `//`, they do not produce block comments. That distinction matters in one place: you cannot nest block comments. `/* /* */ */` ends at the first `*/`, leaving the trailing `*/` as a syntax error.

Comments are removed before compilation, in the translation phase that precedes preprocessing: each comment is replaced by one space, which is why `int/**/x;` still compiles as two tokens. Comments cost nothing at runtime. They do matter for a different reason: a comment that disagrees with the code is worse than no comment, because it is a claim you will believe later.

## From source to executable

The pipeline has four stages, and knowing which one failed is most of debugging a build error.

```
source (.c) → preprocessor → compiler → assembler → object (.obj) → linker → executable (.exe)
```

In practice people collapse the middle into "compile", which is why the two halves of the toolchain get confused:

- The **compiler** turns one translation unit into one object file. It knows nothing about other files. This is why `#include` matters: the preprocessor pastes the header in before compilation, so the compiler sees the declarations.
- The **linker** takes object files plus libraries and resolves symbols across them. This is where "undefined reference" and "unresolved external symbol" come from. The code compiled fine; the linker could not find the definition.

The distinction has a practical payoff, and the error format is a clue. An error that names a source file and line, usually with a `C` prefix such as `C2065`, came from the compiler. An error that names a symbol and says it is unresolved, with an `LNK` prefix such as `LNK2019`, came from the linker, and the fix is a missing definition or a missing library — not a syntax error in the file you are staring at. Some errors are reported by another tool; `fatal error C1083: Cannot open include file` is the compiler's preprocessor saying the header could not be found. Read the code and the wording, not only the position.

## Breakpoints and the watch window

A breakpoint stops execution before the marked line runs. Left-click in the left margin, or press `F9` on the line.

To inspect values, open the **Watch** window while the debugger is stopped: **Debug → Windows → Watch**. Add expressions and they re-evaluate on every step. `Locals` and `Autos` are cheaper alternatives that fill themselves in.

One thing that trips people up: the watch window evaluates in the current scope. A variable declared inside a block is not in scope after the block closes. Its lifetime has ended at that point, and the compiler may reuse or optimize away the storage, so the watch entry will report it as undefined. Reading the old address after the block has exited does not bring the value back; it is undefined behavior. Set the breakpoint inside the block, where the variable is alive, rather than trying to look at it from outside.

## What to check when the build fails

Read the first error, not the last. Compilers cascade: one missing semicolon can produce twenty follow-on errors, and fixing the first one often clears all of them.

Then classify it by the diagnostic code and wording:

- A `C` error that names a file and line, such as `C2065` (undeclared identifier) → compiler. Syntax, types, undeclared identifier.
- `C1083` cannot open include file → the compiler's preprocessor. The include path is wrong.
- `LNK2019` or `LNK2001`, unresolved external symbol → linker. Missing definition or library.
- "The project is out of date" and nothing runs → build system. Check which file you actually edited.

The next note in this series covers the arithmetic types and their ranges, which is where most of the interesting bugs live once the build is clean.
