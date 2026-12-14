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
updatedAt: "2026-12-14T14:56:00.000Z"
sources:
  - title: "进制"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Ps4dwxh64itsLQkSvYAcxo3snsc"
    accessed: "2026-12-14"
corrections: []
---

Before you trust a `printf` output or an integer that overflows, you have to be fluent in what the machine actually stores. Registers are bit patterns. A memory dump is bytes. An immediate operand printed as `0x4C8` is the same value as `1224` or `10011001000`. This note covers the representation layer: storage units, base conversion, and arithmetic with carries and borrows.

## Storage units

The smallest unit is a **bit**, one binary digit. A bit carries no magnitude worth speaking of; its value is that it distinguishes exactly two states. On, off. True, false. Set, clear.

A **byte** is eight bits. It is the smallest unit the machine addresses: a pointer steps in bytes, not bits. Everything else is a multiple of a byte.

| Unit | Width | C/C++ type on common x86-64 ABIs |
| --- | --- | --- |
| byte | 8 bits | `char`, `uint8_t` |
| word | 16 bits | `short`, `uint16_t` |
| dword (double word) | 32 bits | `int`, `uint32_t` |
| qword (quad word) | 64 bits | `long long`, `uint64_t`, pointer |

That table is worth memorizing, because C types are not guaranteed widths and debuggers use these names constantly. A `DWORD PTR [rbp-0x8]` in a debugger view is a 32-bit read at a fixed offset from the frame pointer. A `QWORD PTR [rax]` is a 64-bit read at an address held in `rax`.

Note that "word" is a moving target. On x86 it means 16 bits, inherited from the 8086. In some C standards and on other architectures it can mean the natural register width. When the width matters, say the width. Say "16-bit" rather than "word".

## Base conversions and capacity units

Four bases appear in this work:

- Decimal: each digit takes 0-9.
- Binary: each digit takes 0-1.
- Octal: each digit takes 0-7.
- Hexadecimal: each digit takes 0-9 and a-f, where a=10, b=11, c=12, d=13, e=14, f=15.

Hexadecimal is the default notation in compiler diagnostics, memory dumps, and file offsets. It is not a formality. Two hex digits map cleanly onto one byte, which is why a 4-byte `int` shows up as eight hex characters. Reading hex as pairs of digits, left to right, gives you the bytes in order.

Capacity units are powers of 1024:

```
1 KB = 1024 B
1 MB = 1024 KB
1 GB = 1024 MB
1 TB = 1024 GB
1 PB = 1024 TB
```

This is why a drive sold as "1 TB" reports less in the operating system. The vendor counts decimal: 1 TB = 1000^4 bytes. The OS counts binary: 1000^4 / 1024^4 is roughly 0.909. The difference is not lost space. It is two different definitions of the same suffix.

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

Two things follow directly from the above and account for most integer bugs in C.

First, **signed and unsigned are the same bits**. A 32-bit value `0xFFFFFFFF` is 4294967295 as unsigned and -1 as signed. The subtraction `0x00000000 - 0x00000001` does not "underflow" in the arithmetic unit. It wraps to `0xFFFFFFFF`, and whether that reads as a huge number or as minus one depends only on the instruction the compiler chose: `jb` versus `jl`, `mul` versus `imul`. When a comparison surprises you, look at which branch the compiler emitted. That tells you how the operands were declared, regardless of what the code comment claims.

Second, **widths truncate silently**. Adding two 32-bit values in a 32-bit register discards the carry out of bit 31. That is why `int` overflow is undefined behavior in C but perfectly well defined at the instruction level. The hardware does the obvious thing. The compiler is allowed to assume you never overflow, and optimizes accordingly.

## What comes next

Bases and borrows are the floor. The next layer up is two's complement in detail: how negation works, why `-x` is `~x + 1`, and how sign extension differs from zero extension when a narrow value is widened into a 64-bit register. After that, the C integer type system and what the compiler actually emits for each type.
