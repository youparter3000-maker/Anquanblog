---
title: "Integer Types, Ranges, and Why Your Values Wrap"
description: "Exact widths and ranges for the common MSVC integer types, the two's complement boundary, and how 968538415281 becomes 0xB1 without an error."
slug: c-integer-types-and-truncation
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T15:22:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Types of Arithmetic Data"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mv1GwxxyniVIx8knmckc7ZYcnzb"
    accessed: "2026-12-14"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: common MSVC types only, unsigned rows listed separately, integer promotion before assignment conversion, chained truncation of a negative char, float-to-integer range rules, binary64 precision, fixed-width typedef limits, and the cast for %X."
---

Assign a value that does not fit into an integer variable and the compiler says nothing at error level. It converts. No exception and no error; the number you read back is not the number you wrote. The default MSVC warning level, `/W3`, does not complain about a constant that is narrowed in an initializer, although `/W4` does (`C4305` for a truncation of a constant, `C4244` for a conversion that may lose data). That silent behavior is behind a large share of integer bugs, and the only defense is knowing the widths and the conversion rules.

## The types and their widths

These are the widths under MSVC on Windows, which is the platform this series targets. Other platforms differ, and the last section covers where.

| Type | Bytes | Signed range | Unsigned type | Unsigned range |
| --- | --- | --- | --- | --- |
| `char` | 1 | -128 to 127 | `unsigned char` | 0 to 255 |
| `signed char` | 1 | -128 to 127 | — | — |
| `unsigned char` | 1 | — | `unsigned char` | 0 to 255 |
| `short`, `short int` | 2 | -32768 to 32767 | `unsigned short` | 0 to 65535 |
| `int`, `signed int` | 4 | -2147483648 to 2147483647 | `unsigned int` | 0 to 4294967295 |
| `long`, `long int` | 4 | -2147483648 to 2147483647 | `unsigned long` | 0 to 4294967295 |
| `long long` | 8 | -9223372036854775808 to 9223372036854775807 | `unsigned long long` | 0 to 18446744073709551615 |

The table lists the basic types. `<stdbool.h>` adds `bool`, `<stdint.h>` adds exact and least-width types, and MSVC adds its own extensions such as `__int64`; none of them change the rules below.

Two rows deserve attention. `char` is 1 byte and is signed on MSVC by default. The standard leaves that choice to the implementation: whether plain `char` is signed or unsigned is decided by the compiler and its options. MSVC treats `char` as unsigned by default when targeting ARM, and the `/J` option makes plain `char` unsigned on x86-64 as well, giving it the range 0 to 255. If you depend on the sign of `char`, write `signed char` or `unsigned char`.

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

`0x80` is the interesting one. As an unsigned value it is 128. Read as signed, its top bit is set, so it means -128. There is no positive 128 in an 8-bit signed type. The four patterns above are `char` on MSVC, where plain `char` is signed.

The general rule holds for a two's complement type with *n* value bits and no padding: unsigned runs `0` to `2^n - 1`, and signed runs `-2^(n-1)` to `2^(n-1) - 1`, using one bit for the sign. The standard describes a type by its number of value bits, its sign bit, and any padding bits; on MSVC there are no padding bits, so the width in bits is the value bits plus the sign bit. Signed has one more negative value than positive, and that asymmetry is where `INT_MIN` negation bugs come from.

Whether the top bit is data or a sign is the entire difference between signed and unsigned. The bits are identical; only the interpretation changes.

## Wrapping at the boundary

Add 1 to the largest `char` value and you get the smallest:

```c
char n4 = 0x7f;    // 127
char n5 = n4 + 1;  // -128 on MSVC, not 128
char n6 = n5 - 1;  // 127 again
```

Read this through the actual rules, not as an 8-bit add. Before the addition, `n4` is promoted to `int`, so `n4 + 1` is the `int` value 128. No overflow happens in the addition. The overflow-looking result comes from the assignment: 128 is not representable in `char`, so the assignment converts it. For a signed target, the result of an out-of-range conversion is implementation-defined or raises a signal; MSVC documents it as taking the low bits, which is how 128 becomes `0x80`, or -128. The second line converts 127 back to `char` with no change.

This is different from signed arithmetic overflow, which is undefined behavior. `int n = INT_MAX; n + 1` has no defined result, and the compiler may assume it never happens and optimize accordingly. The hardware instruction does wrap deterministically, but the C expression is not defined. Unsigned overflow is defined: it wraps modulo `2^n`, and that is guaranteed. So there are three separate rules to keep apart: unsigned arithmetic wraps modulo the width, an out-of-range signed conversion is implementation-defined (or raises a signal), and signed arithmetic overflow is undefined behavior.

## Truncation

When a value is converted to an unsigned type that cannot represent it, the result is defined: repeatedly add or subtract `2^n` until the value fits, which for a two's complement representation means keeping the low *n* bits. The rule is mechanical: take the binary representation, keep the low *n* bits, drop the rest.

```c
char n = 967845;
```

`967845` is `0x000EC4A5` in 32 bits. The low 8 bits are `0xA5`, which is 165 as `unsigned char` and -91 as `signed char`. The upper `0x000EC4` is gone. The assignment is to `char`, which on MSVC is signed; MSVC documents the out-of-range result as the low bits, and `/W4` warns with `C4305` because the constant is truncated.

```c
char n1 = -78544;
```

`-78544` is `0xFFFECD30` as a 32-bit two's complement value. The low 8 bits are `0x30`, so `n1` is 48 on MSVC. Note that the sign does not "carry over" — the result is positive even though the input was negative, because the bits that encoded the sign were truncated away. If you want a result the standard defines rather than one MSVC documents, convert to `unsigned char` first and then to `char`.

The pattern holds at every width, with the same caveat: the bit-keeping rule is the guaranteed rule for unsigned targets, and the documented rule on MSVC for signed targets.

| Conversion | Bits kept |
| --- | --- |
| `int`, `long`, `long long` → `unsigned char` | low 8 |
| `int`, `long` → `unsigned short` | low 16 |
| `long long` → `unsigned int` | low 32 |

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

Every result is a suffix of the same 64-bit pattern. `0xB1`, `0x60B1`, `0x816360B1` — read the original right to left and you can predict each answer without computing anything. The three unsigned rows are guaranteed by the standard. The three signed rows are the documented MSVC result; `/W4` flags each with `C4305`.

The signed types need one more step. `0x816360B1` as a 32-bit signed value has its top bit set, so its decimal value is negative: `0x816360B1 - 0x100000000` = -2124193615. `0x60B1` as a 16-bit signed value is positive, 24753. Same bits, different reading.

## Chained truncation

Conversions compound when you convert through several types:

```c
int n = 9856475242;      // 0x000000024B7DE06A, low 32 bits kept on MSVC
                         // n = 0x4B7DE06A = 1266540650
char ch = n;             // 0x6A = 106
unsigned int n0 = ch;    // 0x0000006A = 106, widened
short n1 = n;            // 0xE06A = -8086 as signed
```

`ch` is `0x6A`, 106. When that is widened back into `unsigned int`, the result is `0x0000006A`, not `0xFFFFFF6A`, because `ch` is signed and 106 is positive. Now suppose `ch` is negative instead: `char ch = -128;`, which is `0x80`.

Widening a negative `char` does not zero-extend. The value is converted, not the bytes copied. `char` is promoted to `int` by sign extension, so -128 becomes the `int` -128, and `(unsigned int)ch` then converts that `int` to unsigned by adding `2^32`: the result is `0xFFFFFF80`, not `0x00000080`. On MSVC, `(unsigned int)(signed char)-128` prints `FFFFFF80`. If you want the raw low byte, go through `unsigned char` first: `(unsigned int)(unsigned char)ch` is `0x00000080`, because `unsigned char` promotes to `int` as the positive value 128. That difference is the source of the classic "why is my negative number suddenly huge" bug.

## Float to integer

Assigning a floating point value to an integer type truncates toward zero, provided the truncated value is representable in the target type. There is no rounding.

```c
double dbl = 6.35;
int n0 = dbl;    // 6, not 7
```

`-6.35` would become `-6`, not `-7`. If you want rounding, call `round()` and accept that it returns a double.

Range is a separate question from precision. The floating value after truncation must fit in the target type; if it does not — `1e20` into `int`, or a NaN — the conversion is undefined behavior. The compiler is not required to clamp it, and no error is guaranteed.

Precision is the second limit. A `double` is binary64 on MSVC, with a 53-bit significand, so every integer up to `2^53` is exact, but not every integer above it. `2^53 + 1` and `2^53 + 2` are both above the limit, yet `2^53 + 2` is representable exactly in binary64 (it needs only 53 significant bits once the trailing zero is dropped), while `2^53 + 1` is not and rounds. Converting large integers to `double` and back is not a round trip.

## Where the widths actually vary

The table above is MSVC. The standard only guarantees relative ordering — `sizeof(char) == 1`, `sizeof(short) <= sizeof(int) <= sizeof(long) <= sizeof(long long)` — and a minimum range for each. Everything else is the platform's choice.

Two models account for most systems:

| Model | `int` | `long` | Pointer | Typical platform |
| --- | --- | --- | --- | --- |
| LLP64 | 32 | 32 | 64 | Windows x64 |
| LP64 | 32 | 64 | 64 | Typical 64-bit Linux and macOS targets |

So `long` is 4 bytes on Windows and 8 on Linux, on the same 64-bit hardware. Code that assumes one and runs on the other gets different answers, and the bug is silent.

This is why `<stdint.h>` exists. `int32_t` and `uint64_t` are exact-width types with the same width on every platform that provides them. They are optional: an implementation offers `intN_t` only if it has a type of exactly that width, with no padding bits, and two's complement representation. On MSVC and the usual 64-bit platforms they exist, but the standard does not force every conforming implementation to provide them.

Fixed width also does not make a struct portable across a wire or a file. Two compilers can lay out the same struct differently because of padding and alignment, and the bytes of a multi-byte value depend on endianness. For anything that crosses a file format, a network packet, or a platform boundary, encode each field explicitly, byte by byte, rather than writing the struct's memory out directly.

Three defenses against this class of bug, in order of cost:

1. **Use fixed-width types** at every boundary, and encode each field according to the format's rules. `int32_t`, not `int`, in a struct you serialize, with explicit byte order.
2. **Test on the other platform.** A `long` truncation bug does not show up on the platform where `long` is wide enough.
3. **Put platform-specific code behind one interface.** One file that knows `long` is 4 bytes here and 8 there, and nothing else in the codebase has to care.

## What to take away

The widths are knowable, and the conversion rule is mechanical: keep the low bits, drop the rest. The danger is not that the behavior is mysterious — it is that it is silent.

When a value looks wrong, write it in hex. `printf("%X", (unsigned)n)` answers most of these questions immediately, and the hex pattern tells you at a glance whether you are looking at truncation, sign extension, or wraparound. The cast is not optional: `%X` expects an `unsigned int`, and passing an `int` is undefined behavior even when the bits look the same. For fixed-width types, use the format macros in `<inttypes.h>`, such as `PRId32` and `PRIx64`, so the format matches the type on every platform.
