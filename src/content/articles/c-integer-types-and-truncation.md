---
title: "Integer Types, Ranges, and Why Your Values Wrap"
description: "Exact widths and ranges for every C integer type, the two's complement boundary, and how truncation turns 968538415281 into 0xB1 without an error."
slug: c-integer-types-and-truncation
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T15:22:00.000Z"
updatedAt: "2026-12-14T15:22:00.000Z"
sources:
  - title: "算术数据的类型"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mv1GwxxyniVIx8knmckc7ZYcnzb"
    accessed: "2026-12-14"
corrections: []
---

Assign a value that does not fit into an integer variable and the compiler says nothing. It truncates. No exception, no warning by default, and the number you read back is not the number you wrote. That silent behavior is behind a large share of integer bugs, and the only defense is knowing the widths exactly.

## The types and their widths

These are the widths under MSVC on Windows, which is the platform this series targets. Other platforms differ, and the last section covers where.

| Type | Bytes | Signed range | Unsigned range |
| --- | --- | --- | --- |
| `char` | 1 | -128 to 127 | 0 to 255 |
| `signed char` | 1 | -128 to 127 | — |
| `unsigned char` | 1 | — | 0 to 255 |
| `short`, `short int` | 2 | -32768 to 32767 | 0 to 65535 |
| `unsigned short` | 2 | — | 0 to 65535 |
| `int`, `signed int` | 4 | -2147483648 to 2147483647 | 0 to 4294967295 |
| `unsigned int` | 4 | — | 0 to 4294967295 |
| `long`, `long int` | 4 | -2147483648 to 2147483647 | 0 to 4294967295 |
| `unsigned long` | 4 | — | 0 to 4294967295 |
| `long long` | 8 | -9223372036854775808 to 9223372036854775807 | 0 to 18446744073709551615 |
| `unsigned long long` | 8 | — | 0 to 18446744073709551615 |

Two rows deserve attention. `char` is 1 byte and is signed on MSVC by default, which is not guaranteed by the standard — on ARM, plain `char` is unsigned. If you depend on the sign of `char`, write `signed char` or `unsigned char`.

And `long` is 4 bytes here, the same width as `int`. That is the Windows convention, not the language's. See the platform section below.

## Why the ranges are asymmetric

An 8-bit type holds 256 distinct values, `2^8`. Splitting them evenly would give -128 to 127, and that is exactly what two's complement does, because it assigns the zero pattern `0x00` to zero and has no separate negative zero.

The boundary patterns are worth memorizing for `char`:

```
0x00 =    0
0x7F =  127   // 0111 1111, largest positive
0x80 = -128   // 1000 0000, most negative
0xFF =   -1   // 1111 1111
```

`0x80` is the interesting one. As an unsigned value it is 128. Read as signed, its top bit is set, so it means -128. There is no positive 128 in an 8-bit signed type.

The general rule: for a type of *n* bits, unsigned runs `0` to `2^n - 1`, and signed runs `-2^(n-1)` to `2^(n-1) - 1`. Signed has one more negative value than positive, and that asymmetry is where `INT_MIN` negation bugs come from.

Whether the top bit is data or a sign is the entire difference between signed and unsigned. The bits are identical; only the interpretation changes.

## Wrapping at the boundary

Add 1 to the largest signed value and you get the smallest:

```c
char n4 = 0x7f;    // 127
char n5 = n4 + 1;  // -128, not 128
char n6 = n5 - 1;  // 127 again
```

At the hardware level this is a plain 8-bit add: `0111 1111 + 1` overflows to `1000 0000`, which reads as -128. The wrap is symmetric, so subtracting 1 from `0x80` returns `0x7F`.

Be careful here, because the C standard and the hardware disagree. Signed overflow is **undefined behavior** in C. The compiler is permitted to assume it never happens and to optimize accordingly. The hardware wraps deterministically, but a compiler that constant-folds `n4 + 1` into `-128` is doing you no favor — with optimization on, it may eliminate the branch you were relying on. Unsigned overflow is defined: it wraps modulo `2^n`, and that is guaranteed.

## Truncation

When a value does not fit, the extra high bits are discarded. The rule is mechanical: take the binary representation, keep the low *n* bits, drop the rest.

```c
char n = 967845;
```

`967845` is `0x000EC4A5` in 32 bits. Keeping the low 8 bits gives `0xA5`, which is 165 unsigned and -91 signed. The upper `0x000EC4` is simply gone.

```c
char n1 = -78544;
```

`-78544` is `0xFFFECD30` as a 32-bit two's complement value. The low 8 bits are `0x30`, so `n1` is 48. Note that the sign does not "carry over" — the result is positive even though the input was negative, because the bits that encoded the sign were truncated away.

The pattern holds at every width:

| Conversion | Bits kept |
| --- | --- |
| `int`, `long`, `long long` → `char` | low 8 |
| `int`, `long` → `short` | low 16 |
| `long long` → `int` | low 32 |

## A larger example

Take `968538415281`, which is `0x000000E1816360B1` in 64 bits, and assign it to several types:

```c
unsigned char  ch = 968538415281;  // 0xB1
unsigned short n0 = 968538415281;  // 0x60B1
unsigned int   n1 = 968538415281;  // 0x816360B1
short          n3 = 968538415281;  // 0x60B1
int            n4 = 968538415281;  // 0x816360B1
long           n5 = 968538415281;  // 0x816360B1
```

Every result is a suffix of the same 64-bit pattern. `0xB1`, `0x60B1`, `0x816360B1` — read the original right to left and you can predict each answer without computing anything.

The signed types need one more step. `0x816360B1` as a 32-bit signed value has its top bit set, so its decimal value is negative: `0x816360B1 - 0x100000000` = -2124193615. `0x60B1` as a 16-bit signed value is positive, 24753. Same bits, different reading.

## Chained truncation

Truncation compounds when you convert through several types:

```c
int n = 9856475242;      // 0x000000024B7DE06A, truncated to 32 bits
                         // n = 0x4B7DE06A = 1266540650
char ch = n;             // 0x6A = 106
unsigned int n0 = ch;    // 0x6A = 106, widened, sign-extended or not
short n1 = n;            // 0xE06A = -8086 as signed
```

`ch` is `0x6A`. When that is widened back into `unsigned int`, the result is `0x0000006A`, not `0xFFFFFF6A`, because `ch` is signed and 106 is positive. Had `ch` been negative, say `0x80`, widening to a wider signed type would sign-extend to `0xFFFFFF80`, while widening to unsigned would zero-extend to `0x00000080`. That difference is the source of the classic "why is my negative number suddenly huge" bug.

## Float to integer

Assigning a floating point value to an integer type truncates toward zero. There is no rounding.

```c
double dbl = 6.35;
int n0 = dbl;    // 6, not 7
```

`-6.35` would become `-6`, not `-7`. If you want rounding, call `round()` and accept that it returns a double.

The reverse direction is lossy in a different way. A 32-bit `int` holds up to 2147483647 exactly in a `double`, but a 64-bit `long long` above `2^53` does not fit in a double's mantissa and will be rounded. Converting large integers to `double` and back is not a round trip.

## Where the widths actually vary

The table above is MSVC. The standard only guarantees relative ordering — `sizeof(char) == 1`, `sizeof(short) <= sizeof(int) <= sizeof(long) <= sizeof(long long)` — and a minimum range for each. Everything else is the platform's choice.

Two models account for most systems:

| Model | `int` | `long` | Pointer | Typical platform |
| --- | --- | --- | --- | --- |
| LLP64 | 32 | 32 | 64 | Windows x64 |
| LP64 | 32 | 64 | 64 | Linux, macOS |

So `long` is 4 bytes on Windows and 8 on Linux, on the same 64-bit hardware. Code that assumes one and runs on the other gets different answers, and the bug is silent.

This is why `<stdint.h>` exists. `int32_t` and `uint64_t` are fixed-width and mean the same thing everywhere. For anything that crosses a file format, a network packet, or a platform boundary, use them instead of `int` and `long`.

Three defenses against this class of bug, in order of cost:

1. **Use fixed-width types** at every boundary. `int32_t`, not `int`, in a struct you serialize.
2. **Test on the other platform.** A `long` truncation bug does not show up on the platform where `long` is wide enough.
3. **Put platform-specific code behind one interface.** One file that knows `long` is 4 bytes here and 8 there, and nothing else in the codebase has to care.

## What to take away

The widths are knowable, and the truncation rule is mechanical: keep the low bits, drop the rest. The danger is not that the behavior is mysterious — it is that it is silent.

When a value looks wrong, write it in hex. `printf("%X", n)` answers most of these questions immediately, and the hex pattern tells you at a glance whether you are looking at truncation, sign extension, or wraparound.
