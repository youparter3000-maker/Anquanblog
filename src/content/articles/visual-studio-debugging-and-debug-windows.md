---
title: "C Debugging in Visual Studio: Breakpoints, Debug Windows, and Project Settings"
description: "Set breakpoints, read the watch and memory windows, control the image base, and configure arguments and working directories in a Visual Studio C debug session."
slug: visual-studio-debugging-and-debug-windows
category: c-toolchain
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-18T18:42:39.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "IDE and Debugging Introduction"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/QsOdwRN4YivaqckyJHecE0V0nLQ"
    accessed: "2026-12-18"
corrections:
  - date: "2026-12-18"
    note: "Corrected void main to int main(void), the off-by-one sum (i<10000 sums 1..9999), the x86-only 0x00400000 image base claim, the Ctrl+T description (Go To, not in-file search), and the VC6.0 FPU story. Verified shortcuts against Microsoft's default-keybinding reference and the address values with MSVC 14.44."
---

A debugger is a way to run a program under controlled conditions: stop it at a chosen instruction, read the state, then continue. The notes walk through that loop in Visual Studio — setting a breakpoint, stepping, opening the debug windows — and then wander into project settings, editor shortcuts, a VC6.0 curiosity, and Git. Project creation, the `F5` versus `Ctrl+F5` distinction, and the compile/link pipeline are covered in the companion setup article; this one picks up at the breakpoint.

## A first breakpoint

The notes start with a loop and a breakpoint marker:

```c
int main(void)
{
    int nSum = 0;
    for (int i = 1; i < 10000; ++i)
    {
        nSum += i;   /* press F9 here to set a breakpoint */
    }
    printf("sum = %d\n", nSum);
    return 0;
}
```

Two corrections to the source. It wrote `void main()`, which MSVC accepts even at `/W4` but ISO C does not: `main` returns `int`, so use `int main(void)` and return 0. The source also called this "the sum of 1 to 10000", but `i < 10000` stops at 9999. The actual result is **49995000**; a genuine 1-to-10000 sum needs `i <= 10000` and gives 50005000. Both values were checked by running the loop. This is exactly the kind of off-by-one a breakpoint exposes — put it inside the loop and watch `i` on the last iteration.

Set a breakpoint by clicking the left margin or pressing `F9` on the line, then start with `F5`. `Ctrl+F5` runs without the debugger, so breakpoints are ignored.

## Randomized base addresses and virtual memory

The notes say to disable **randomized base address** under Project Properties → Linker → Advanced, after which `hInstance` points at `0x00400000`, in both console and Windows programs. The underlying idea is right — a process sees a private virtual address space, and processes are isolated from one another — but the fixed address is platform-specific.

`0x00400000` is the default image base for a **32-bit (x86)** executable. With ASLR enabled (the default), Windows relocates the image and the base varies per run. On x64 the default base is `0x0000000140000000`. Measured with `GetModuleHandle(NULL)` under MSVC 14.44:

| Build | ASLR | Module base |
| --- | --- | --- |
| x64 | on (default) | `0x00007FF6........` (varies per run) |
| x64 | `/DYNAMICBASE:NO` | `0x0000000140000000` |
| x86 | disabled | `0x00400000` |

`hInstance` is the module handle: the base address of the executable image in that process's virtual address space. It is not a physical address. Disabling randomization makes it reproducible, which is handy when you want a pointer or a crash address to mean the same thing on every run. Unless you are debugging at that level, leave ASLR on.

## Project settings that affect the debug session

Several properties change what the debugger actually launches. The notes point at three:

| Property | Typical value | Effect |
| --- | --- | --- |
| Command | `$(TargetPath)` | The executable to run — VS expands this to the full path of the build output. |
| Command Arguments | *(empty)* | Passed to `argv`; add flags your program expects here. |
| Working Directory | `$(ProjectDir)` | The process's current directory, so relative file paths resolve from the project folder. |

`$(TargetPath)` and `$(ProjectDir)` are VS macros, not shell variables. The working directory matters more than it looks: a program that opens `"data.txt"` reads it relative to this setting, not to the folder you launched VS from. The source's example path (`D:\dddd\Test\Test\ProFirst04\ProFirst04Test\`) is just one machine's layout.

## Include directories and symbol files

The notes distinguish three include settings, and the distinction is worth keeping:

- **Include Directories** — global, per-user/per-platform list, searched for angle-bracket includes `<...>`.
- **Additional Include Directories** — per-project, under C/C++ → General; this is where local headers usually go.
- **External include directories** — headers outside the project tree.

In modern VS the first two both end up as compiler include paths; prefer **Additional Include Directories** for anything project-specific so the setting travels with the project file. Quote includes `"..."` search the source file's own directory before the include paths, angle includes `<...>` do not.

**Symbols** are `.pdb` files. The Options → Debugging → Symbols page controls which symbol locations are searched and whether to load symbols for all modules or just selected ones. The source says "symbol files are pdb debug files"; precisely, a PDB holds the debug information that maps machine code back to source lines and local variable names. Without matching PDBs, the debugger stops at an address but cannot show meaningful names or line numbers. Microsoft's public symbol server is the usual source for system DLLs.

## Editor and navigation shortcuts

The notes list a few editor shortcuts. Two need correcting against Microsoft's default keybindings:

| Key | Command | What it does |
| --- | --- | --- |
| `Ctrl+J` | `Edit.ListMembers` | Reopens the IntelliSense member list if it was dismissed. |
| `Ctrl+F` | `Edit.Find` | Find within the current file. |
| `Ctrl+T` | `Edit.GoToAll` | Go to a type, file, or symbol across the solution. |
| `Shift+F12` | `Edit.FindAllReferences` | Find all references — the command behind "Find All References" in the right-click menu. |

The source described `Ctrl+T` as "search this file"; that is `Ctrl+F`. `Ctrl+T` opens Go To and searches by name across the whole solution. Right-click → **View Call Hierarchy** inspects who calls a method and what it calls. Bindings depend on the selected keyboard profile; check Tools → Options → Environment → Keyboard if one does not match. The remaining edit shortcuts (comment/uncomment, build, step) are in the setup article.

## Refactoring and interface panes

**Rename** (right-click a symbol → Rename, or `F2`) is the refactor the notes call out: it renames the declaration and every reference VS can resolve. Review the changes before accepting, since a rename tool only sees what the IDE can bind to a symbol.

For panes, **Solution Explorer** shows projects and files, **Class View** shows the code's type structure, and everything else is reachable from the **View** menu. These are layout choices; none changes the build.

## Breakpoints beyond F9

The notes list four kinds:

- **Simple breakpoint** — `F9` on a line. Stops before that line executes.
- **Conditional breakpoint** — right-click a breakpoint → Conditions; stops only when an expression is true. The notes warn that this is a poor fit for large loops, because the condition is evaluated on every hit and can slow the run substantially.
- **Action breakpoint (tracepoint)** — logs a message to the Output window when hit, optionally without stopping. Useful when you want a value over many iterations rather than one pause.
- **Data breakpoint** — stops when the value at an address changes. Set it on a variable or address when you know *what* is being corrupted but not *which* statement does it.

Also listed: **Restart (`Ctrl+Shift+F5`)** to begin a new run without stopping and starting manually, and the stepping commands — `F11` (Step Into), `F10` (Step Over), `Shift+F11` (Step Out). Step Into enters a call on the current line; Step Over runs it whole; Step Out returns from the current function.

## The debug windows

When execution is stopped, the windows under Debug → Windows show different views of the same process:

- **Watch** — add expressions and read their values; change the display radix (decimal/hex) and evaluate expressions on the spot.
- **Memory** — raw bytes at an address, editable, with format and highlight controls.
- **Call Stack** — the chain of active function calls; click a frame to inspect its locals.
- **Modules** — loaded DLLs and the executable, with paths and symbol-load status. The notes' screenshot shows exactly this, including the "symbols loaded / symbols skipped" column.
- **Breakpoints** — list, disable, delete, or filter all breakpoints.
- **Diagnostics Tools** — CPU and memory usage during the run.
- **Autos** — variables VS guesses are relevant near the current line. **Locals** — all variables in the current frame.
- **Disassembly** and **Registers** — machine instructions and register values, for debugging below source level.

A Watch entry follows scope. A variable declared in a block is not readable from a breakpoint after the block ends; setting the breakpoint inside the block is the fix.

Selecting a library function and pressing `F1` opens its documentation. The notes call this MSDN; Microsoft's documentation now lives at Microsoft Learn (`learn.microsoft.com`). The shortcut still works.

## Attaching to a running process

The notes ask how to debug a program that is already running: **Debug → Attach to Process**. Pick the process and the debugger connects to it. This is the right tool for a service or an executable you cannot launch from the IDE. Breakpoints set after attaching take effect at the next hit; source and binaries must match for line numbers to line up.

## A VC6.0 floating-point curiosity

The source closes with a historical note. In VC6.0, this program could fail at `scanf`:

```c
#include <stdio.h>
int main(void)
{
    float f;
    scanf("%f", &f);   /* VC6.0: may raise "floating point support not loaded" */
    return 0;
}
```

Adding a floating-point operation initializes the coprocessor:

```c
float f = 0.0;         /* the float operation causes FPU setup */
scanf("%f", &f);       /* runs normally */
```

The mechanism is the `_fltused` symbol: old MSVC linkers pulled in floating-point startup support only when object code referenced `_fltused`, which an actual floating-point operation does and a bare declaration does not. This is a VC6.0-era behavior. Modern MSVC initializes the FPU for you, so the first program runs normally today — keep the note as history, not as advice for current code.

## Git from the IDE

The final few lines are a Git primer: the four areas are working tree → staging area → local repository → remote repository, with `git add`, `git commit`, and `git push` moving changes between them. The listed commands — `git init`, `git add *`, `git commit -m "..."`, `git status`, `git log`, `git diff test.cpp`, `git clone`, `git checkout` — are still valid, and Visual Studio includes Git in the IDE. Prefer `git add .` over `git add *` so hidden files are not skipped, and note that modern Git splits `checkout` into `git switch` (change branch) and `git restore` (discard file changes).

## Checklist

- Return `int` from `main`; watch loop bounds — `i < 10000` excludes 10000.
- For a reproducible address, disable ASLR; expect `0x00400000` on x86 and `0x0000000140000000` on x64.
- Set the working directory if the program opens files by relative path.
- Use Additional Include Directories for project headers; keep PDBs available for symbol names.
- `Ctrl+F` finds in a file, `Ctrl+T` goes to a symbol across the solution.
- Match the breakpoint type to the question: value, condition, log, or memory write.
- Attach to Process for code that is already running.
- The VC6.0 FPU issue is historical; current MSVC does not need the workaround.
