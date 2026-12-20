---
title: "C Switch Internals: Jump Tables, Case Order, and Fallthrough"
description: "How MSVC compiles switch: compare chains for few cases, jump tables for dense ranges, sparse tables, case ordering, default placement, and fallthrough."
slug: c-switch-internals-jump-tables
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-20T08:33:51.000Z"
updatedAt: "2026-12-20T08:54:30.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Switch Case Mechanism"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/RClNwxYBYi41rvkBixgcdBCcn1d"
    accessed: "2026-12-18"
corrections:
  - date: "2026-12-20"
    note: "Corrected publishedAt: the initial value was entered two days early (18 Dec) instead of the actual publish time on 20 Dec."
  - date: "2026-12-18"
    note: "Restated the 0x00400000 image base as x86-only (x64 default is 0x0000000140000000); filled the empty 'more than three cases' section with verified disassembly; clarified that a jump table is an optimization, not a language rule. Verified all dispatch patterns, case-table ordering and fallthrough with MSVC 14.44 x86 Debug."
---

A `switch` looks like a list of labels, but the compiler has to turn it into machine code. The strategy changes with the shape of the case values: a few cases become a chain of comparisons, a dense range becomes a jump table, and gaps in the range become table entries that point at `default`. The notes work through all of these in x86 disassembly. This article keeps the mechanism and corrects the platform-specific parts. The language rules for case labels are in the branching article.

## Making addresses reproducible

The notes begin by disabling **randomized base address** under Project Properties → Linker → Advanced, so `hInstance` points at a fixed address and disassembly offsets are stable across runs. Two corrections to that claim:

- `0x00400000` is the default image base of a **32-bit (x86)** executable. On x64 the default is `0x0000000140000000`, and with ASLR enabled the base is randomized on both — a measured x64 run with ASLR on gave `0x00007FF6........`.
- Disabling ASLR is a local debugging convenience, not a requirement for understanding `switch`. The relative structure of the dispatch code is the same; only the absolute addresses change.

The rest of the notes use x86 Debug listings with `ebp`-relative locals and `add esp,4` after each `printf` (cdecl caller cleanup). That is why the addresses look like `00C71896`. Optimized and x64 builds use different addressing and register conventions, but the two dispatch strategies below still apply.

## A few cases: a comparison chain

For three or fewer cases, MSVC emits a linear chain of `cmp` / `je` pairs followed by a jump to `default`:

```asm
mov   eax,dword ptr [argc]
mov   dword ptr [ebp-0D0h],eax
cmp   dword ptr [ebp-0D0h],1
je    case_1
cmp   dword ptr [ebp-0D0h],2
je    case_2
cmp   dword ptr [ebp-0D0h],3
je    case_3
jmp   default
```

Each case is tested in order. I reproduced this with a three-case switch under MSVC 14.44 x86: the disassembly showed `cmp [ebp-4],1 / je`, then `cmp ...,2 / je`, then `cmp ...,3 / je`, then `jmp` to the default body. Cost grows linearly with the number of cases.

## Many cases: a jump table

The notes' "more than three cases" section is empty — the heading promises the disassembly but the code block has no body. Here is the missing piece, reproduced with a four-case switch (cases 1–4 plus `default`):

```asm
mov   eax,dword ptr [argc]
mov   dword ptr [ebp-4],eax
mov   ecx,dword ptr [ebp-4]
sub   ecx,1                 ; smallest case becomes index 0
mov   dword ptr [ebp-4],ecx
cmp   dword ptr [ebp-4],3   ; largest index
ja    default               ; out of range -> default
mov   edx,dword ptr [ebp-4]
jmp   dword ptr [table+edx*4]
```

The controlling value is shifted by the smallest case label, range-checked with one unsigned `ja`, and used as an index into a table of code addresses. Dispatch is O(1) regardless of how many cases there are. The compiler chooses this when the range is dense enough; the threshold and the exact cutoff are implementation details, not language rules.

## The table itself

The notes dump the jump table as four-byte addresses, one per case value:

```text
0x0026192C  c4 18 26 00   ; case 1 -> 0x002618C4
0x00261930  d3 18 26 00   ; case 2 -> 0x002618D3
0x00261934  e2 18 26 00   ; case 3 -> 0x002618E2
0x00261938  f1 18 26 00   ; case 4 -> 0x002618F1
```

Each entry is a 32-bit address of the corresponding case body, in little-endian byte order. `c4 18 26 00` reads as `0x002618C4`.

To check the notes' claim that the table is sorted by case value rather than source order, I compiled a switch whose source order was 3, 1, 4, 2. The dispatcher still used `sub ecx,1` and `ja`, and the linked jump table listed the bodies in value order: index 0 (case 1) pointed at the "one" body, index 1 (case 2) at "two", index 2 (case 3) at "three", index 3 (case 4) at "four". The source order affects where the bodies sit in the function, not their position in the table. Running the program with a controlling value of 3 printed "three", as expected.

## Gaps in the range

When cases are missing from a dense range, the table keeps an entry for every index in the range, and the unused entries point at `default`. The notes use cases 1–8 with 2, 4, and 7 removed:

```text
0x0082193C  c4 18 82 00   ; case 1 -> body
0x00821940  0f 19 82 00   ; case 2 -> default
0x00821944  d3 18 82 00   ; case 3 -> body
0x00821948  0f 19 82 00   ; case 4 -> default
...
```

The `ja` bounds check still uses the largest case value, so an out-of-range input goes straight to `default`, while an in-range but missing value reaches the same place through a table entry. This is why a jump table can cover sparse case sets cheaply as long as the overall range is not too wide. If the range is very large relative to the number of cases, the compiler falls back to a comparison chain instead of allocating a big table.

## Moving default around

The notes move `default` from the end of the switch to the middle, between cases 4 and 5, and observe that the table is unchanged. That is consistent with the mechanism: `default` is not a numbered case and has no table slot. It is the target of the `ja` bounds check and of any gap entries. Its source position only decides where its body sits in the function, not how dispatch reaches it.

## Omitting break

The notes remove the `break` from `default` and feed the switch a value of 8, which no case handles. The output is two lines:

```text
This program has more than 8 arguments
This program has 5 arguments
```

Control reaches `default` because no case matches, then falls straight through into the `case 5` body because `default` had no `break`. I reproduced this: with cases 1–7 present, case 8 removed, `default` before `case 5`, and no `break` on `default`, an input of 8 printed exactly those two lines. Fallthrough is ordinary sequential execution after a jump; the labels do not create scopes or boundaries. Add `break` to `default` unless sharing the next arm's statements is deliberate, and mark deliberate fallthrough with a comment.

## Checklist

- Disabling ASLR fixes absolute addresses only; `0x00400000` is x86, `0x0000000140000000` is x64.
- Few cases → `cmp`/`je` chain; dense ranges → range check plus `jmp [table+index*4]`.
- The table is indexed by case value after subtracting the smallest case, not by source order.
- Missing values in the range point at `default`; `default` itself has no table slot.
- A missing `break` on `default` falls through into the next arm.
- These are compiler choices; the C language guarantees behavior, not a particular dispatch strategy.
