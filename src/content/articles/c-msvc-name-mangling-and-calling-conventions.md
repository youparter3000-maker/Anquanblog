---
title: "MSVC Name Mangling, Calling Conventions, and obj Symbols"
description: "Decode MSVC x86 calling conventions, C and C++ decorated names, UNDNAME.EXE, and COFF obj symbol visibility when the Watch window cannot resolve a name."
slug: c-msvc-name-mangling-and-calling-conventions
category: c-toolchain
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-29T00:40:00.000Z"
updatedAt: "2026-12-29T00:40:00.000Z"
sources:
  - title: "语法中作用域和生命周期原理"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/CTLTwCspAiWV0Nk1kbccBLWDnRh"
    accessed: "2026-12-29"
corrections: []
---

## What a calling convention actually agrees on

A calling convention is a contract between caller and callee. It has five parts, not four — the source note omits register preservation:

1. **Argument order** — on x86 `__cdecl`, arguments are pushed right to left, so the first argument is at the lowest address (`[ebp+8]`).
2. **Argument medium** — stack slots, registers, or a mix.
3. **Stack cleanup** — who removes the arguments after the call (`add esp, N` in the caller, or `ret N` in the callee).
4. **Return value location** — `EAX` for 32-bit scalars, `EDX:EAX` for 64-bit integers, `ST(0)` or `XMM0` for floating point, and a caller-allocated hidden pointer for large structs.
5. **Register preservation** — which registers the callee must restore (`EBX`, `ESI`, `EDI`, `EBP` on x86 MSVC) and which it may freely clobber (`EAX`, `ECX`, `EDX`).

MSVC x86 offers three named conventions:

| Convention | Argument passing | Stack cleanup | Typical use |
| --- | --- | --- | --- |
| `__cdecl` | All on stack, right to left | **Caller** (`add esp, N`) | Default for C; supports variadic functions such as `printf` |
| `__stdcall` | All on stack, right to left | **Callee** (`ret N`) | Win32 API; cross-language ABI on 32-bit Windows |
| `__fastcall` | First two DWORD-sized arguments in `ECX`, `EDX`; rest on stack | **Callee** | MSVC-specific optimization |

`__cdecl` is the only one that can support `printf(...)`: the callee has no way to know how many arguments the caller pushed, so only the caller can clean the stack. In VC6.0 disassembly the cleanup is visible right after each call:

```asm
004010FF  68 C8 00 00 00    push  0C8h
00401104  68 64 00 00 00    push  64h
00401106  E8 FA FE FF FF    call  @ILT+0(_add) (00401005)
0040110B  83 C4 08          add   esp,8
```

For `fooTest(100,200,300)` the same pattern ends with `add esp,0Ch`. The arguments are right-to-left (`64h`, `0C8h`, `12Ch`) and the caller removes 12 bytes after the return. Stack space is immediately reusable: once the function returns, its frame is free, and the next call writes over the old bytes. In the memory dump at `0x0019FE80`, the frame is filled with `CC` (`int 3` debug fill), and at `0x0019FED8` the three arguments `64 00 00 00`, `C8 00 00 00`, `2C 01 00 00` (100, 200, 300) sit ready to be overwritten by the next call. Nothing wipes freed stack bytes — which is why uninitialized locals and stale pointers to dead frames can appear to "work".

![x86 __cdecl argument layout, caller cleanup, and stack reuse](/figures/calling-convention-stack.svg)

**On x64 Windows these distinctions collapse.** There is one native calling convention: the first four integer/pointer arguments go in `RCX`, `RDX`, `R8`, `R9`, the first four floating-point arguments in `XMM0`–`XMM3`, and the caller reserves 32 bytes of shadow space before the call. MSVC accepts `__cdecl`, `__stdcall`, and `__fastcall` on x64 as no-ops; `__vectorcall` is a separate extension for vector arguments. Do not carry 32-bit stack-layout habits into an x64 debugger.

## Why C and C++ symbols look different in an obj file

C has no function overloading, so an x86 `__cdecl` function `addmynam` is emitted with a leading underscore: `_addmynam`. C++ allows overloads, templates, namespaces, and member functions, so the compiler **decorates** (mangles) each name with its type signature. MSVC x86 examples from the note:

```c
// C++ name mangling: ?fun@@YAXH@Z   void return, one int parameter, __cdecl
// C++ name mangling: ?fun@@YAHH@Z   int return, one int parameter, __cdecl
// C++ name mangling: ?fun@@YAHHH@Z  int return, two int parameters, __cdecl
// C++ name mangling: ?fun@@YGHHH@Z  int return, two int parameters, __stdcall
```

`YA` encodes `__cdecl`; `YG` encodes `__stdcall`. The return type and parameters are part of the symbol, which is how two `fun` overloads coexist in one obj file. A C object file looking for plain `_fun` cannot link against `?fun@@YAHHH@Z`. That is the entire reason for `extern "C"`: it tells the C++ compiler to emit the C-style undecorated name for that declaration or definition. In a C translation unit `extern "C"` is a syntax error; C already emits the C name.

A `static` local variable also needs a unique symbol, because different functions — and even different nested blocks — may declare `static int nTest`. The compiler folds the enclosing scope, nesting level, calling convention, return type, and parameters into the name:

```cpp
void add(int x)
{                              /* level 1 */
    {                          /* level 2 */
        static int nTest = 100;  // _?nTest@?2??add@@YAXH@Z@4HA
        {                      /* level 3 */
            static int nTest3 = 100; // _?nTest3@?3??add@@YAXH@Z@4HA
        }
    }
    {                          /* level 4 */
        static int nTest1 = 100; // _?nTest1@?4??add@@YAXH@Z@4HA
    }
}
```

For `_?nTest@?1??add@@YAXM@Z@4HA`:

| Fragment | Meaning |
| --- | --- |
| `_?nTest@` | mangled `static` local named `nTest` |
| `?1??` | nesting level 1 inside the enclosing function |
| `add@@` | function name `add` |
| `YAXM@Z` | `__cdecl`, `void` return, one `float` (`M`) parameter |
| `@4HA` | data symbol (`4`), `int` (`H`) |

Change the return type from `void` (`X`) to `int` (`H`), or the parameter from `float` (`M`) to `int` (`H`), and the decorated name changes — which is why the note's Watch window fails when it guesses the C name. VC6.0's Watch window applies C decoration rules; with a `.cpp` file, typing `g_nTest3` yields `CXX0017: Error: symbol "g_nTest3" not found` even though the variable's bytes are visible in the memory window. You can inspect the memory address directly, or decode the full decorated name.

## `UNDNAME.EXE`: turn a decorated name back into a signature

MSVC ships `UNDNAME.EXE` in `Common\Tools` (on modern Visual Studio installs it lives under the VC `bin` directory):

```text
D:\Program Files (x86)\Microsoft Visual Studio\Common\Tools>UNDNAME.EXE -f ?add@@YAXXZ
Microsoft (R) Windows NT(R) Operating System
UNDNAME Version 5.00.1768. Copyright (C) Microsoft Corp. 1981-1998

>> ?add@@YAXXZ == void __cdecl add(void)
```

`-f` fully undecorates the name; without it, only the `class::member` part is decoded. Feed it the symbol copied from the obj file or linker error and you get the exact return type, calling convention, and parameter list back.

## Why short names are absent from the obj string table

The note observes that in VC6.0 `proTest.obj`, a C function or global whose name is eight characters or longer appears as plain text near the end of the file, while shorter names such as `add` do not; and that `static` functions and `static` globals appear only if referenced. Both observations have concrete COFF explanations rather than mysterious compiler behavior.

A COFF symbol record has an 8-byte `Name` field. If the name fits in 8 bytes it is stored **inline**, padded with nulls; only longer names store a zero followed by a 4-byte offset into the string table. Searching the raw obj bytes for `"add"` finds nothing because `_add` is inside the symbol table proper, not in the string table at the end. The cutoff is about where the text is stored, **not** about whether the symbol exists — the linker resolves `_add` normally. The note's "greater than 7 characters" rule is the exact `> 8 bytes including the leading underscore` boundary for C names; `addmynam` (8 letters plus `_` = 9 bytes) spills into the string table, `mynameni` does not. For C++ names, mangling almost always pushes the decorated string past 8 bytes, which is why `?nTe@@3HA` shows up as readable text.

Internal linkage is a separate rule. A `static` function or `static` global can be dropped by the compiler when no code in the translation unit references it, so no symbol is emitted at all. A non-`static` global or function has external linkage and must remain available for other translation units even if this file never calls it. That is why `static int addmynam()` needs a call site to appear in the obj dump while `int addmynae()` does not.

## Fixing a randomized load address for debugging

A 32-bit PE executable normally loads at `ImageBase = 0x00400000`, but with ASLR enabled the actual base changes on each run. VC6.0 has no ASLR, so its stack and data addresses are repeatable (`0x0019FF20` in the note's disassembly); modern Visual Studio keeps ASLR on by default, so the same addresses shift slightly even with a fixed base. The note's hex-editor recipe — find the `PE` signature, go down a few rows, and change the `04` in the DLL characteristics byte to `00` — is clearing `IMAGE_DLLCHARACTERISTICS_DYNAMIC_BASE` (`0x0040`) in the PE optional header. That disables ASLR for that exe.

On Visual Studio 2022, do not patch the built binary by hand. Set the linker option **`/DYNAMICBASE:NO`** (Project Properties → Linker → Advanced → Randomized Base Address: No) so every rebuild reproduces the same addresses. Note that the PE `CheckSum` field also changes when you patch a file directly, which is harmless for a local debug exe but another reason to prefer the linker flag. Keep this debug-only: shipping without ASLR removes a cheap exploit mitigation.

