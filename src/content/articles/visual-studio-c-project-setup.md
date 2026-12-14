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
updatedAt: "2026-12-14T15:20:00.000Z"
sources:
  - title: "算术数据的类型"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mv1GwxxyniVIx8knmckc7ZYcnzb"
    accessed: "2026-12-14"
corrections: []
---

Most beginners fight the IDE for a week and then give up on understanding it. The cost is real: when the build fails, you cannot tell whether the compiler rejected your code or the linker could not find something, and the error message is useless until you know which stage produced it.

This note covers the minimum you need to stop fighting. A reference for the language itself is at [cppreference](https://en.cppreference.com/w/), which tracks the current standard and is the only source worth trusting for library behavior.

## IDE

IDE stands for Integrated Development Environment. The name describes a bundle, not a feature: editor, compiler driver, debugger, and project system in one window. In this series the compiler is MSVC, shipped with Visual Studio 2022.

You can build C with a text editor and a command line. The IDE is a convenience, and it is worth knowing which part of it you are actually using, because each part can be replaced independently.

## Creating the project

Two words come up immediately and are often confused. A **solution** is a container. A **project** is a build target inside it. One solution can hold several projects that reference each other.

1. Create a solution. Visual Studio offers to create a project at the same time; take that offer.
2. Choose the **Windows Console Application** template. It sets the subsystem to console, which means the program gets a terminal window instead of a GUI.
3. The template adds a `.cpp` file. Delete it, then right-click the project in Solution Explorer, choose **Add → New Item**, and create `test.c`.

The `.c` extension matters. MSVC compiles `.c` as C and `.cpp` as C++. If you leave the template file in place and write C in it, you get C++ semantics — different rules for implicit conversions, different treatment of `void*`, and name mangling in the linker. Renaming is not enough either: the project has a per-file compile setting, and the extension is what the compiler driver actually looks at.

## Shortcuts

These are the ones worth muscle memory. Note that the first is specific to one person's setup, not a default.

| Key | Action |
| --- | --- |
| `F6` | Build solution |
| `F5` | Start debugging |
| `Ctrl+F5` | Start without debugging |
| `F9` | Toggle breakpoint on the current line |
| `F10` | Step over |
| `F11` | Step into |
| `Ctrl+/` | Comment or uncomment the selection |
| `Ctrl+T` | Go to symbol or file by name |

`F6` is not the default on every installation. The default for Build Solution is `Ctrl+Shift+B`. If `F6` does nothing, check **Tools → Options → Environment → Keyboard** rather than assuming the build failed.

The difference between `F5` and `Ctrl+F5` is not cosmetic. `F5` attaches the debugger before the process starts, which is why breakpoints work and why the program pauses on an unhandled exception. `Ctrl+F5` runs the binary with no debugger attached. A bug that reproduces under `F5` and vanishes under `Ctrl+F5` is usually an uninitialized variable: the debug build fills stack memory with a recognizable pattern, the release path does not.

`F10` and `F11` differ by one thing: whether a call on the current line is entered. `F10` runs the whole call and stops on the next line. `F11` goes inside. When you step into something and land in a library header you did not want to read, `Shift+F11` steps out.

## Comment syntax

```c
// single line comment

/*
   block comment
   spans multiple lines
*/
```

`Ctrl+/` toggles line comments on the selected lines. It does not produce block comments; it prefixes each line with `//`. That distinction matters in one place: you cannot nest block comments. `/* /* */ */` ends at the first `*/`, leaving the trailing `*/` as a syntax error.

Comments are stripped before compilation. They cost nothing at runtime. They do matter for a different reason: a comment that disagrees with the code is worse than no comment, because it is a claim you will believe later.

## From source to executable

The pipeline has four stages, and knowing which one failed is most of debugging a build error.

```
source (.c) → preprocessor → compiler → assembler → object (.obj) → linker → executable (.exe)
```

In practice people collapse the middle into "compile", which is why the two halves of the toolchain get confused:

- The **compiler** turns one translation unit into one object file. It knows nothing about other files. This is why `#include` matters: the preprocessor pastes the header in before compilation, so the compiler sees the declarations.
- The **linker** takes object files plus libraries and resolves symbols across them. This is where "undefined reference" and "unresolved external symbol" come from. The code compiled fine; the linker could not find the definition.

The distinction has a practical payoff. If the error names a line in your source, the compiler is talking. If the error names a symbol and says unresolved, the linker is talking, and the fix is a missing definition or a missing library — not a syntax error in the file you are staring at.

## Breakpoints and the watch window

A breakpoint stops execution before the marked line runs. Left-click in the left margin, or press `F9` on the line.

To inspect values, open the **Watch** window while the debugger is stopped: **Debug → Windows → Watch**. Add expressions and they re-evaluate on every step. `Locals` and `Autos` are cheaper alternatives that fill themselves in.

One thing that trips people up: the watch window evaluates in the current scope. A variable declared inside a block is not in scope after the block closes, and the watch entry will report it as undefined even though it is still in memory. Use the `&` address and cast if you need to look anyway, but usually the right move is to set the breakpoint inside the block.

## What to check when the build fails

Read the first error, not the last. Compilers cascade: one missing semicolon can produce twenty follow-on errors, and fixing the first one often clears all of them.

Then classify it:

- Names a file and line → compiler. Syntax, types, undeclared identifier.
- Says unresolved external or LNK2019/LNK2001 → linker. Missing definition or library.
- Says cannot open include file → preprocessor. Include path is wrong.
- Says the project is out of date and does nothing → build system. Check which file you actually edited.

The next note in this series covers the arithmetic types and their ranges, which is where most of the interesting bugs live once the build is clean.
