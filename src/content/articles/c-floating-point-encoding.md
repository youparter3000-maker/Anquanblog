---
title: "C Floating Point: Fractions, IEEE 754, and Bit Patterns"
description: "How decimal and binary fractions relate, how a binary32 value is laid out, and how to inspect a float without undefined behaviour."
slug: c-floating-point-encoding
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:43:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Data in Memory and Floating-Point Encoding"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/P6grwgSpNisXFBk75T5cnsesnYf"
    accessed: "2026-12-17"
corrections: []
---

The notes move from positional notation to IEEE 754 and then to programs that inspect bits. The examples are mostly right, but a repeated sum is wrong, the special-value rules assign a sign where none is required, and the int-to-float demonstration accesses an `int` through a `float *`. This article keeps the useful derivations and fixes those points. Byte order and uninitialised memory are in the companion article.

## Positional notation

An integer's digits are powers of the base. For decimal `321`, the digits mean `3*100 + 2*10 + 1`. For binary `1011`, they mean `1*8 + 0*4 + 1*2 + 1`, which is 11.

Fractional digits continue with negative powers:

| Binary digit | 1 | 0 | 1 | 1 |
| --- | --- | --- | --- | --- |
| Place value | 1/2 | 1/4 | 1/8 | 1/16 |
| Contribution | 0.5 | 0 | 0.125 | 0.0625 |

The notes write the sum of `0.1011` twice as `0.5 + 0.125 + 0.0625 = 0.6825`. The arithmetic is wrong: the sum is **0.6875**. A quick check in a program printed 0.6875. The place values are right.

## Decimal fraction to binary fraction

Repeatedly multiply the fraction by 2, record the integer part, and continue with the fractional remainder:

```
0.5   * 2 = 1.0  -> digit 1, remainder 0      => 0.1
0.625 * 2 = 1.25 -> digit 1, remainder 0.25
0.25  * 2 = 0.5  -> digit 0, remainder 0.5
0.5   * 2 = 1.0  -> digit 1, remainder 0      => 0.101
```

The notes' first example mixes bases: "0.625 * 10 = take 6, remainder 0.25" is decimal digit extraction, not a conversion to binary. It produces the decimal digits `.625`; the binary conversion is the multiply-by-2 sequence above.

For `0.0025`, the notes multiply eight times without producing a 1, then a ninth time to get 1, and conclude "approximately 0.000000001". The binary digits really do begin `0.000000001...`, meaning the first 1 is at the ninth fractional bit. That is about `2^-9`, or 0.001953125, **not** `10^-9`. A string of binary digits is not a decimal power. Some decimal fractions never terminate in binary, which is the root of the `0.1 + 0.2` problem.

## IEEE 754 binary32

A `float` on MSVC is a 32-bit IEEE 754 binary32 value:

```
sign | exponent (8 bits) | fraction (23 bits)
```

- **Sign**: 0 positive, 1 negative. It applies to every form, including infinity and NaN.
- **Exponent**: stored with a bias of 127. For a normal number the value is `(-1)^sign * 1.fraction * 2^(exponent - 127)`. Saying "greater than 127 means right shift" is ambiguous; the formula is the rule. Exponent 127 means `2^0`.
- **Fraction**: 23 stored bits. Normal numbers have an implicit leading 1, so the significand is `1.fraction`, not just the stored bits.

Special cases need care:

| Exponent | Fraction | Meaning |
| --- | --- | --- |
| all 0 | 0 | positive or negative zero, depending on sign |
| all 0 | nonzero | subnormal number, no implicit leading 1 |
| all 1 | 0 | +infinity or -infinity, depending on sign |
| all 1 | nonzero | NaN, sign ignored semantically |

The notes say exponent all zeros is "0, special value, don't consider", and treat infinity and NaN as requiring a sign bit of 1. Both are wrong. Subnormals are part of the format; the smallest positive `float` is about `1.40129846e-45`. Infinity and NaN can be negative. A test build printed `inf`, `-inf`, and `nan` from the patterns `0x7F800000`, `0xFF800000`, and `0x7FC00000`.

## Inspecting a float

The notes' `CheckFloatMemory` copies four bytes into an `unsigned int` with `memcpy`, then extracts bits by repeated division by 2. For `0.75f` it prints:

```
0-01111110-10000000000000000000000
```

That is correct: sign 0, stored exponent 126 (`126 - 127 = -1`), significand 1.1000... = 1.5, and `1.5 * 2^-1 = 0.75`. The loop uses `disBits[35]` for 32 bits plus two separators, and skips the division at the separator positions; the buffer size is exactly right.

A shorter and clearer version inspects bytes directly:

```c
float value = 0.75f;
unsigned char *bytes = (unsigned char *)&value;
for (size_t i = 0; i < sizeof value; i++) printf("%02x ", bytes[i]);
```

For a bit string, `memcpy` into `uint32_t` and shift with a mask is fine; `memcpy` avoids any aliasing question.

## Converting 36 from int to float

`36` is `0x00000024` as an `int`. As a `float` it is `0x42100000`:

- binary 36 is `100100`, or `1.001 * 2^5`;
- stored exponent is `127 + 5 = 132 = 0x84`;
- the 23 fraction bits are `001` followed by zeros.

The notes' hand-built routine gets this right on MSVC: it found the highest set bit at index 5 and printed `36.000000` with hex `42100000`. But it finishes with:

```c
int nResult = ...;
float *pResult = &nResult;
printf("%f\n", *pResult);
```

That accesses an `int` object through a `float *`. The types are not compatible, so this violates the strict-aliasing rules even though MSVC prints the expected value. Use `memcpy` into a `float` instead:

```c
uint32_t bits = 0x42100000u;
float value;
memcpy(&value, &bits, sizeof value);
printf("%f\n", value);
```

The worksheet's shorter version, `fInt = (float)nInt;`, is the right way to convert: the compiler performs the same bit construction for you.

## Comparing floats

`if (f == 0.2f)` is unreliable because 0.2 is not exactly representable in binary. It is not always false: if both sides come from the same rounded constant, the comparison succeeds. It fails after different computations are supposed to produce the same mathematical value.

Use an absolute or relative tolerance when the scale is known:

```c
#include <math.h>
if (fabsf(value - 0.2f) < 1e-6f) { /* close enough */ }
```

Choose the tolerance from the domain. An integer comparison is better when the quantity is inherently discrete.

## Worksheet exercise 5: triangle area

Heron's formula in the attachment is correct in shape:

```c
p = (a + b + c) / 2;
area = sqrt(p * (p - a) * (p - b) * (p - c));
```

Four things are missing:

- Check the `scanf("%f%f%f", ...)` return value; it must be 3.
- Reject non-positive sides as well as the triangle inequality. Negative values can pass a careless inequality check.
- Include `<math.h>` and link the math library where required.
- The product inside `sqrt` can be slightly negative from rounding for a nearly degenerate triangle; clamp tiny negatives to zero or compute in `double`.

Printing with `%f` promotes a `float` argument to `double`, so that part is fine.

## Checklist

- `0.1011` in binary is 0.6875, not 0.6825.
- A leading `0.000000001` in binary is about `2^-9`, not `10^-9`.
- binary32 is sign, biased exponent, and fraction with an implicit leading 1 for normal values.
- Subnormals, both signed infinities, and NaNs are part of the format.
- Use `memcpy` to move between a float and its bit pattern.
- Avoid exact float equality; pick a tolerance that matches the problem.
