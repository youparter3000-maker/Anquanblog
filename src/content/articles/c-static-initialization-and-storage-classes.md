---
title: "Static Initialization in C and C++: .data, _cinit, and Guard Flags"
description: "How C and C++ static variables get initialized: compile-time constants, _cinit dynamic initializers, VC6.0 guard bitmasks, and storage-class specifiers."
slug: c-static-initialization-and-storage-classes
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-29T00:30:00.000Z"
updatedAt: "2026-12-29T00:30:00.000Z"
sources:
  - title: "语法中作用域和生命周期原理"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/CTLTwCspAiWV0Nk1kbccBLWDnRh"
    accessed: "2026-12-29"
corrections: []
---

## Two kinds of initialization, and only one of them is compile-time

Every object with static storage duration — file-scope globals, `static` globals, and `static` locals — exists before `main` starts. What differs between C and C++ is *when* the initializer value becomes available.

C requires the initializer of a static-storage object to be a **constant expression**. A variable or a function call is rejected:

```c
int nTest = 200;
static int g_nTes = nTest;   /* error C2099: initializer is not a constant */
static int g_nTes = 100;     /* OK */
int g_nTes1 = 88;            /* OK */
```

Because the value is known at compile time, the compiler writes the bytes directly into the initialized data section of the object file. Non-zero values land in `.data` (or a `const` section for const objects); zero-initialized and uninitialized objects are grouped into the zero-fill area commonly called `.bss`. The loader maps the pages and zero-fills `.bss` before the first instruction of the CRT startup runs. There is no per-variable initialization code in the exe.

The source note's phrase "initialized into a read-only region, a read/write region, and an uninitialized region" is a compressed way of saying `.rdata`, `.data`, and `.bss`. `const` objects go into read-only pages; writable initialized vars go into `.data`; uninitialized or all-zero vars go into `.bss`. See the Windows process layout article for how these sections affect exe size.

C++ relaxes the rule. A static-storage object may be initialized by a variable or a function return value:

```cpp
int GetValue()
{
    return 100;
}

static int g_nTest2 = GetValue();
int g_nTest3 = GetValue();
```

That value is a runtime value, so it cannot be baked into the file. The compiler emits initialization code that runs before `main`.

![Timeline of static initialization from link time through _cinit to main](/figures/static-initialization-timeline.svg)

## `_cinit()` and what runs before `main`

In VC6.0's CRT startup, `_cinit()` handles the pre-`main` work in three broad steps:

1. Initialize the floating-point coprocessor (`_fpinit`).
2. Run C++ global constructors through the `_initterm` pointer table.
3. Execute the dynamic initializers for programmer-defined globals and static-storage objects.

Step 3 is where `g_nTest2 = GetValue()` and `static int T = n;` in C++ actually evaluate. The source note calls these "in the uninitialized region" because their bytes are zero in the file until `_cinit()` fills them in; the storage itself is zero-initialized first, then overwritten at startup. That is dynamic initialization, not `.bss` semantics you can rely on before `_cinit()` completes.

A `static` local with a *constant* initializer in C is different: its bytes are already in `.data` (or `.bss`) when the process is mapped, so there is nothing for `_cinit()` to do.

## Why `static int nTest = 100;` emits no instructions in C

Compare the disassembly of two one-line changes inside the same function. First, the `static` local:

```c
int add(int x, int y)
{
    static int nTest = 100;
    return x + y;
}
```

In the VC6.0 disassembly, line 36 produces **no assembly at all**. The next instruction belongs to `return x + y`:

```asm
00401098  8B 45 08      mov  eax,dword ptr [ebp+8]
0040109B  03 45 0C      add  eax,dword ptr [ebp+0Ch]
```

Change one keyword to make it automatic:

```c
int add(int x, int y)
{
    int nTest = 100;
    return x + y;
}
```

Now line 35 emits a store into the stack frame:

```asm
00401098  C7 45 FC 64 00 00 00   mov  dword ptr [ebp-4],64h
```

That single `mov` is the whole difference. The automatic object is created and initialized on every call; the `static` local is a global object whose `100` was written into `.data` at build time. Its initializer runs once because it never runs in the function body at all.

The same debug session shows where the `static` local lives. In the Watch window, `nTest` resolves to `0x00426A3C` alongside `g_szBuf1` (`0x00426A30 "Hello"`), `g_nTest2` (`0x00426A38`), and `g_nTest3` — all in the initialized data area. An uninitialized `static` local is placed with the uninitialized globals instead. Internal-linkage names such as `g_nTest3` are mangled, so the C-rule Watch window reports `CXX0017: Error: symbol "g_nTest3" not found` even though the bytes are right there in the memory window. Name mangling is covered in the companion toolchain article.

## The one-time guard bitmask — and why it is not thread-safe

C++ allows a `static` local to be initialized from a runtime value:

```c
int fun(int y)
{
    static int nTest = y;
    printf("%p,%d\n", &nTest, nTest++);
    return 100;
}
```

Here the compiler must generate a guard: on the first call it computes `y`, writes `nTest`, and marks it initialized; on later calls it skips the initializer. VC6.0 implements this with a **bitmask in static data**, one bit per `static` local rather than a separate flag object per variable.

With ten `static int` locals (`nTest1` through `nTest10 = y`), the memory dump at `0x00427EE4` shows the guard bytes next to the variables: a `03` byte appears where two bits have been set, and a further byte holds `FF`. Every eight `static` locals need another guard byte; alignment then pads those guard bytes into a 4-byte slot. The guard's location is arbitrary as far as C is concerned — it is an implementation detail of that compiler, stored near the variables it guards.

The source note demonstrates this by writing `(&nTest)[-1] = 0;` to clear the guard bit and force re-initialization. **That expression is undefined behavior.** `&nTest` points to one `int`; subtracting one forms a pointer outside that object and dereferencing it violates the C object bounds rules. It happens to touch the adjacent guard byte in one VC6.0 Debug build, and nothing more general than that. Do not use it, and do not reason about production code from it.

The real defect it exposes is concurrency. A bitmask guard has **no lock**. Two threads entering `fun` for the first time can both see "not initialized", both run the initializer, and race on writing the guard bits. The source note states this plainly: VC6.0's mechanism is unsafe in a multithreaded process, and relying on it in a library initializer is a race. C++11 fixed this at the language level with thread-safe function-local static initialization ("magic statics"); MSVC implements it with a guarded check plus synchronization (controllable via `/Zc:threadSafeInit`), and the guard is a runtime object rather than a bare bit in data. C has no equivalent one-time dynamic initializer, because C static locals only take constant expressions.

## Storage-class specifiers and what the compiler actually honors

The note lists four specifiers that often get blurred together with scope and lifetime:

| Specifier | Meaning | Where it applies |
| --- | --- | --- |
| `auto` | Automatic storage duration (the default for block variables) | Block-scope variables; cannot be used on globals or statics |
| `register` | Hint to place the object in a register | Automatic variables and function parameters only |
| `static` | Internal linkage at file scope; static storage duration and one-time initialization inside a function | Globals, functions, block variables |
| `extern` | Declaration of an object or function with external linkage, defined elsewhere | File-scope declarations (and local declarations referring to a global) |

`register int i = 10;` is a hint, not a command. In a Debug build (`/Od`), MSVC keeps variables in stacked memory so the debugger can inspect and modify them; the hint is effectively ignored. In a Release build the optimizer puts short-lived scalars in registers whether or not `register` is written. A global, a `static` global, or a `static` local cannot be a register variable: it must have an address that stays valid for the whole program, so it cannot live exclusively in a register. The note's restriction to `int`, `char`, and pointer types is a description of typical use, not a C standard limit — any scalar type may be declared `register`. C++17 deprecated the keyword and C++20 removed it; `auto` in C++ means something completely different (type deduction).

`extern` is the counterpart to file-scope `static`. Two translation units share one global by declaring `extern int g;` in one and defining `int g;` in the other. When C++ code must expose that symbol to a C caller, the declaration needs `extern "C"` to suppress C++ name mangling. `extern "C"` is invalid in a C translation unit — the source note is right on that point — which is why shared headers guard it with `#ifdef __cplusplus`.

## Assignment is not initialization

The note's examples repeatedly show statements like `g_nTes = n;` inside a function and conclude that "global and `static` global variables can be initialized multiple times". That mixes up two operations. An *initializer* appears in the declaration and, for static storage duration, runs once before `main`. An *assignment* inside a function body emits code and executes on every call:

```c
static int g_nTes = 100;

int fun(int n)
{
    static int T = 100;
    g_nTes = n;              /* runs every call, emits code */
    printf("%d\n", g_nTes++);
    return 100;
}
```

Calling `fun(1)`, `fun(10)`, `fun(100)` prints `1`, `10`, `100` because each call overwrites `g_nTes` first. `T`, by contrast, is initialized once and keeps incrementing across calls (`100`, `101`, `102` in a loop). The distinction is not that `static` globals are re-initialized; `static` controls **linkage** at file scope, not whether assignment is allowed. Only a `static` *local* has the "initialize once" rule, and that rule is about its initializer, never about later assignments to it.
