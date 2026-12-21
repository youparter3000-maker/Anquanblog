---
title: "C Function Calls: Stack Frames and Calling Conventions"
description: "How x86 MSVC builds a call: stack frames, prologue and epilogue, cdecl vs stdcall vs fastcall cleanup, register saving, and why printf must be cdecl."
slug: c-function-calls-and-calling-conventions
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-21T16:00:25.000Z"
updatedAt: "2026-12-21T16:00:25.000Z"
sources:
  - title: "Function Call Mechanism and Principles"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/FrqAwd2qWisJegkdxi2chCR2nKe"
    accessed: "2026-12-21"
corrections:
  - date: "2026-12-21"
    note: "Corrected the register explanation (registers are CPU storage, not array indices; ECX is a general register that MSVC thiscall uses for this), the fastcall parameter rule, the Debug/Release stack-space claim, and the 'one stack per function' wording to 'one stack frame per function'. Verified all call sequences with MSVC 14.44 x86 disassembly."
---

A `call` instruction does more than jump. Before control reaches the callee, the caller pushes arguments and a return address; inside the callee, a prologue reserves a frame and saves state; on the way out, an epilogue tears it down. The rules that decide who pushes what, and who cleans up, are the **calling convention**. This article works through the x86 MSVC sequence, because that is the machine the notes disassemble. Function declarations and headers are covered in the functions article; this one is about what the generated code does.

## One stack, many frames

The notes say "one function, one stack" and repeat it three times. That is worth correcting: a thread has **one** stack, and each active call gets a **stack frame** on it. Frames stack up in call order — if `main` calls `Foo`, which calls `Bar`, the stack holds three frames, and `Bar` is the one at the top.

The frame is bounded by two registers. On x86, `EBP` is the **frame base** and stays fixed for the whole call; `ESP` is the **stack top** and moves with every `push`, `pop`, and allocation. Stacks grow downward on x86, so "top" is the lower address and "base" is the higher one. The notes' whiteboard draws exactly this: addresses increase toward the bottom, the stack top at the low-address end, the base at the high-address end.

Why a frame at all? Two reasons the notes hint at:

- It records the **call chain**. Each frame holds the return address of its caller, so when the callee finishes, control resumes at the right instruction.
- It gives each call a **private area** for parameters and locals. Offsets are measured from the fixed `EBP`, not from a moving `ESP`, so a local stays at `[ebp-4]` even as temporaries are pushed and popped.

The notes describe a "trick" of distinguishing frames by the top instead of the base, keeping the base fixed or adjusting the top. That is not how the compiler's normal prologue works — MSVC anchors every frame on `EBP`. Treat the `EBP`-based frame as the standard case.

## Registers: what the notes get wrong

The notes describe `AX`, `CX`, `DX`, `BX`, `SP`, `BP`, `SI`, `DI` as "storage area indices" and call them array subscripts. That is a misleading picture. Registers are small storage locations **inside the processor**, not indices into memory. The sixteen-bit names (`AX`, `CX`, …) are the low halves of the thirty-two-bit registers (`EAX`, `ECX`, …); x86-64 extends them again to `RAX`, `RCX`, and adds `R8`–`R15`. The notes mix all three naming generations together.

Two historically accurate names are worth keeping:

- `CX` is the "count" register, for loop counters.
- `SP` and `BP` are the stack pointer and base pointer.

The claim that `CX` "stores the `this` pointer in C++" is true only for MSVC's x86 `__thiscall` convention, where `ECX` carries `this`. It is a convention, not a property of the register. On x64 there is a single convention and `this` travels in `RCX`.

## What a calling convention fixes

The notes list four questions a convention answers. Stated precisely:

1. Where arguments are placed (registers, stack, or both) and in what order.
2. What storage is used for them.
3. Who releases the argument space — caller or callee.
4. Where the return value is placed.

If caller and callee disagree on any of these, the call corrupts the stack. The return value is normally in `EAX` for integer results on x86.

The four conventions in the notes, with the x86 MSVC details:

| Convention | Argument placement | Cleans up | Typical use |
| --- | --- | --- | --- |
| `__cdecl` | right to left, on the stack | caller | C default; variadic functions |
| `__stdcall` | right to left, on the stack | callee | Win32 API |
| `__fastcall` | first two DWORDs in `ECX`, `EDX`; rest on stack | callee | MSVC-specific |
| `__thiscall` | `this` in `ECX`, rest on stack | callee | C++ member functions (x86 MSVC) |

`__cdecl` is the default when nothing is written. The notes call it "the C standard" — strictly, it is the conventional C ABI on x86, not a clause of the C language, which says nothing about stacks or registers.

## Why `printf` must be `__cdecl`

`printf` takes a variable number of arguments. The callee sees only the format string; it cannot know how many values the caller actually pushed. Therefore it cannot clean them up. Only the caller knows, because it wrote the call. That is why variadic functions use `__cdecl`: the caller executes `add esp,N` after the call. Under `__stdcall` the callee would have to guess `N` with `ret N`, which is impossible for a variadic signature.

## The call sequence, step by step

For a four-argument `__cdecl` call `sum(2, 3, 4, 5)`, MSVC 14.44 x86 Debug emits this at the call site:

```asm
push 5
push 4
push 3
push 2
call _sum
add  esp,10h        ; caller removes 4 arguments x 4 bytes
```

Arguments go right to left, so the first argument sits at the lowest address and is reached at `[ebp+8]`. The `call` pushes the return address before jumping. Inside the callee, the prologue builds the frame:

```asm
push ebp            ; save caller's frame base
mov  ebp,esp        ; new frame base = current top
sub  esp,0Ch        ; reserve 12 bytes for three locals
push ebx            ; save callee-saved registers
push esi
push edi
```

The notes give the same order: push arguments, save the return address via `call`, save the caller's base, set the new base, reserve local space, then save registers. The memory layout that results is:

```text
higher address  [ebp+14h]  argument 4
                [ebp+10h]  argument 3
                [ebp+0Ch]  argument 2
                [ebp+8 ]   argument 1
                [ebp+4 ]   return address
                [ebp   ]   caller's EBP
                [ebp-4 ]   local 1
                [ebp-8 ]   local 2
                [ebp-0Ch]  local 3
lower address   ESP        stack top
```

This is the "base plus offset is a parameter, base minus offset is a local" rule in the notes. Verified disassembly: a function reading four arguments used `[ebp+8]`, `[ebp+0Ch]`, `[ebp+10h]`, `[ebp+14h]`, and wrote its local to `[ebp-4]`.

## Debug versus Release

The notes claim Debug reserves "greater than or equal to" the locals' space while Release reserves "less than or equal to", and attribute some Debug-only bugs to that. The real difference is narrower and more concrete:

- **Debug** (`/Od /RTC1`) reserves space for every local and fills it with `0xCCCCCCCC` before the body runs. Disassembly of a three-local function showed `sub esp,0Ch` followed by three `mov dword ptr [ebp-X],0CCCCCCCCh` instructions. In the GBK code page the byte pair `CC CC` renders as a repeated CJK glyph that readers of Chinese Windows know as the "hot" filler, which is where that familiar Debug value comes from.
- **Release** (optimized) does not initialize locals. It also does not necessarily reserve stack space at all: a local may live in a register, or be optimized away. Reading an uninitialized local reads whatever residue is in that location.

So the advice in the notes is right, but the mechanism is not "space is loose in Debug and tight in Release". It is **initialization plus optimization**. Initializing every local before use is the fix; relying on Debug's `0xCC` fill is not.

The register-saving claim is right for x86 Debug: the callee-saved registers are `EBX`, `ESI`, and `EDI`, saved with `push ebx / push esi / push edi` — twelve bytes for three 32-bit registers. `EAX`, `ECX`, and `EDX` are caller-saved; `EAX` and `EDX` carry integer return values and `ECX` is free for the caller to reuse. In the three-argument example above the compiler emitted no such pushes because the function touched none of those registers; when a function uses them, it saves them.

## Epilogue and cleanup

The notes split the exit into two paths, labelled 13A and 13B. Both start the same way:

```asm
mov  esp,ebp        ; discard local space, no zeroing
pop  ebp            ; restore caller's frame base
```

`mov esp,ebp` releases the reserved locals without clearing them — the notes' "release but do not zero". `pop ebp` restores the caller's frame. Then cleanup diverges:

- **`__stdcall` / `__fastcall` (callee cleans)**: `ret 10h` pops the return address and then releases 16 bytes of arguments. Disassembly confirmed `ret 10h` for a four-argument `__stdcall` and `ret 8` for a `__fastcall` with two stack arguments.
- **`__cdecl` (caller cleans)**: plain `ret` at the end of the callee, and the caller runs `add esp,10h` after the call. Disassembly confirmed both.

In both cases `ESP` ends up back where the caller's arguments started, so the caller continues with an intact stack.

## Checklist

- A thread has one stack; each active call has a frame bounded by `EBP` (fixed) and `ESP` (moving).
- Arguments are at `[ebp+]`; locals are at `[ebp-]`. Addresses grow downward.
- `__cdecl` is the C default and the only convention that supports variadic functions like `printf`, because the caller must clean up.
- `__stdcall` and `__fastcall` clean up with `ret N`; `__fastcall` passes the first two DWORDs in `ECX` and `EDX`.
- Debug fills locals with `0xCCCCCCCC`; Release does not, and may keep locals in registers. Initialize every local.
- Callee-saved registers on x86 are `EBX`, `ESI`, `EDI`; `EAX`, `ECX`, `EDX` are caller-saved.
- These are compiler and ABI choices. C guarantees the behavior of a call, not the shape of the stack frame.
