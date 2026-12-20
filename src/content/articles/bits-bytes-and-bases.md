---
title: "Bits, Bytes, and Bases: The Representation Layer"
description: "Storage units, base conversion, and binary and hex arithmetic with borrows — the data representation layer behind most integer bugs in C."
slug: bits-bytes-and-bases
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T14:56:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Bases"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Ps4dwxh64itsLQkSvYAcxo3snsc"
    accessed: "2026-12-14"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: byte and CHAR_BIT wording, pointer arithmetic steps, endianness in memory dumps, IEC binary prefixes versus SI decimal prefixes, and the signed overflow and instruction-level comparison section."
---

Before you trust a `printf` output or an integer that overflows, you have to be fluent in what the machine actually stores. Registers are bit patterns. A memory dump is bytes. An immediate operand printed as `0x4C8` is the same value as `1224` or `10011001000`. This note covers the representation layer: storage units, base conversion, and arithmetic with carries and borrows.

## Storage units

The smallest unit is a **bit**, one binary digit. A bit carries no magnitude worth speaking of; its value is that it distinguishes exactly two states. On, off. True, false. Set, clear.

A **byte** is the smallest addressable unit of memory. C does not fix it at eight bits: `sizeof(char)` is 1 by definition, and `<limits.h>` only guarantees `CHAR_BIT >= 8`. On x86-64, ARM64, and every other platform this blog targets, `CHAR_BIT` is 8, so a byte is eight bits.

Pointers do not step in bytes. Adding 1 to a `T *` moves it by `sizeof(T)` bytes. For `unsigned char *` that step is one byte, which is why an `unsigned char *` is the usual way to walk the individual bytes of an object.

| Unit | Width | C/C++ type on common x86-64 ABIs |
| --- | --- | --- |
| byte | 8 bits | `char`, `unsigned char` |
| word | 16 bits | `short`, `uint16_t` |
| dword (double word) | 32 bits | `int`, `uint32_t` |
| qword (quad word) | 64 bits | `long long`, `uint64_t`, pointer |

The widths in this table are what these ABIs provide, not what ISO C promises. A debugger will show `DWORD PTR [rbp-0x8]` for a 32-bit read at a fixed offset from the frame pointer, and `QWORD PTR [rax]` for a 64-bit read at the address held in `rax`.

Note that "word" is a moving target. On x86 it means 16 bits, inherited from the 8086. On other architectures the word size is the natural register width — 32 bits on many ARM cores, 64 bits on Alpha and on ARM64 in its 64-bit mode. This is architecture terminology, not a C guarantee. When the width matters, say the width. Say "16-bit" rather than "word".

## Base conversions and capacity units

Four bases appear in this work:

- Decimal: each digit takes 0-9.
- Binary: each digit takes 0-1.
- Octal: each digit takes 0-7.
- Hexadecimal: each digit takes 0-9 and a-f, where a=10, b=11, c=12, d=13, e=14, f=15.

Hexadecimal is common in compiler diagnostics, memory dumps, and file offsets, and it is not a formality. Two hex digits map cleanly onto one byte, which is why a 4-byte `int` shows up as eight hex characters.

Keep two views apart. When a debugger prints the **value** `0x12345678`, the most significant byte comes first, as in decimal. When it prints a **memory dump**, the bytes appear in address order, lowest address first. On a little-endian x86-64 machine those two views disagree: the value `0x12345678` is stored as the bytes `78 56 34 12`. Big-endian machines store it as `12 34 56 78`. A dump that starts `78 56 34 12` on an x86-64 box is a little-endian `0x12345678`, not a different number.

Prefixes are defined twice, and the two definitions differ:

| Decimal (SI) | Value | Binary (IEC) | Value |
| --- | --- | --- | --- |
| 1 kB | 1000 B | 1 KiB | 1024 B |
| 1 MB | 1000^2 B | 1 MiB | 1024^2 B |
| 1 GB | 1000^3 B | 1 GiB | 1024^3 B |
| 1 TB | 1000^4 B | 1 TiB | 1024^4 B |
| 1 PB | 1000^5 B | 1 PiB | 1024^5 B |

This is why a drive sold as "1 TB" shows up as about 931 GB in an OS that divides by 1024. The vendor counts decimal: 1 TB = 1000^4 bytes. Divided by 1024^4, that is about 0.9095 TiB. The difference is not lost space. It is two different definitions behind the same-looking suffix. Not every system displays binary units: macOS and several Linux file managers count decimal, and Windows and many command-line tools count binary. The IEC names `KiB`, `MiB`, and so on are unambiguous, but most software still prints `KB` for 1024 bytes.

## Binary addition

Addition in base 2 follows the same column rules as base 10, except that a column overflows at 2 instead of 10. `1 + 1` writes 0 and carries 1.

```
  1011
+ 1010
------
 10101
```

Column by column, right to left:

1. `1 + 0 = 1`. Write 1, no carry.
2. `1 + 1 = 10`. Write 0, carry 1.
3. `0 + 0 + 1 (carry) = 1`. Write 1, no carry.
4. `1 + 1 = 10`. Write 0, carry 1.
5. The carry lands in a new column. Write 1.

The result is `10101`, which is 21 in decimal. Check it: `1011` is 11, `1010` is 10, and 11 + 10 = 21.

## Binary subtraction

Subtraction needs borrowing. When the top digit is smaller than the bottom digit, borrow one from the next column to the left. That borrowed one is worth **two** in the current column, because the base is 2.

Worked example: `1101 - 0110`.

```
  1101
- 0110
------
  0111
```

Column by column, right to left:

1. `1 - 0 = 1`. Write 1.
2. `0 - 1`. Not enough. Borrow from the next column. The borrowed 1 is worth 2 here, so the column becomes `2 - 1 = 1`. Write 1. The next column now holds `10` instead of `11`.
3. `0 - 1`. Still not enough, because that column was reduced by the borrow. Borrow again from the leftmost column, which holds a 1. The column becomes `2 - 1 = 1`. Write 1. The leftmost column is now empty, effectively 0.
4. `0 - 0 = 0`. Write 0.

Result `0111`, which is 7. Check it: 13 - 6 = 7.

The rule generalizes: a borrow is always worth the base. In base 2 it adds 2 to the column, in base 16 it adds 16.

## Hexadecimal subtraction

Same mechanic, larger base. A borrow is worth 16.

Worked example: `0x3A2 - 0x1B7`.

```
  3 A 2
- 1 B 7
---------
  1 E B
```

Column by column, right to left:

1. `2 - 7`. Not enough. Borrow from `A`. The `A` becomes `9`, and the current column becomes `2 + 16 = 18`, which is `0x12`. So `0x12 - 0x7 = 0xB`. Write B.
2. `9 - B`. `9` is less than `11`. Borrow from `3`. The `3` becomes `2`, and the column becomes `9 + 16 = 25`, which is `0x19`. So `0x19 - 0xB = 0xE`. Write E.
3. `2 - 1 = 1`. Write 1.

Result `0x1EB`, which is 491. Check it: `0x3A2` is 930, `0x1B7` is 439, and 930 - 439 = 491.

## Why this matters in C

Two facts follow from the above, and they explain most integer bugs in C. They are often confused with each other, so keep them separate.

First, **the same 32 bits can mean two numbers**. As an `unsigned int`, `0xFFFFFFFF` is 4294967295. As an `int`, those bits are -1. The bits do not carry a tag. It is the C type that decides how they are interpreted.

Second, **the machine instruction and the C expression are not the same thing**. Take `0x00000000 - 0x00000001`. In C both operands are `int`, so this is signed subtraction. At the instruction level `sub eax, ebx` produces `0xFFFFFFFF` with no trap; the CPU does not know or care whether the operands were meant as signed. The C compiler, however, may assume signed arithmetic never overflows, because signed overflow is undefined behavior. It can fold or reorder expressions on that assumption, so a runtime result of -1 does not make the C expression well defined. With `unsigned int` operands the same instruction gives 4294967295, and that result is guaranteed: unsigned arithmetic is defined modulo 2^32.

The same split applies to comparisons. An unsigned comparison after a subtraction uses a branch like `jb` or `ja`; a signed one uses `jl` or `jg`. But the branch alone does not tell you how the operands were declared. The compiler can choose instructions after it has folded types, inlined functions, or rewritten a loop, and optimization can change which branch appears. When a comparison surprises you, read the declarations and the usual arithmetic conversions first, then the assembly.

Widths behave the same way. In a 32-bit register, adding two 32-bit values discards the carry out of bit 31. That is well defined for `unsigned int`. For `int` it is signed overflow, which is undefined behavior: the hardware does something obvious, but the compiler is allowed to assume it never happens. Negation is another trap. `-INT_MIN` has no representable `int` result, so writing `-x` to dodge a comparison with `INT_MIN` is itself undefined behavior when `x == INT_MIN`.

## What comes next

Bases and borrows are the floor. The next layer up is two's complement in detail: how negation works, why `-x` is `~x + 1`, and how sign extension differs from zero extension when a narrow value is widened into a 64-bit register. After that, the C integer type system and what the compiler actually emits for each type.
