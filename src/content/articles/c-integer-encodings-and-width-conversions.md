---
title: "C Integer Encodings: Sign-Magnitude, Complements, Truncation, and Sign Extension"
description: "How sign-magnitude, ones' complement, and two's complement encode signed integers, why two's complement won, and what happens when values change width in C."
slug: c-integer-encodings-and-width-conversions
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-18T13:36:53.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Integer Encodings"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/SysowJdUpiPADQkdpU3cM45on2c"
    accessed: "2026-12-18"
corrections:
  - date: "2026-12-18"
    note: "Corrected the two's-complement overflow rule, the direction of the modulo-256 derivation, the claim that reinterpreting bytes is the same as assigning a value, the char-signedness assumption in the sign-extension examples, and the int-promotion step in char arithmetic. Verified all bit patterns with MSVC 14.39."
---

A byte can hold 256 patterns. Unsigned integers use all of them for values 0–255. Signed integers have to spend one pattern on the sign, and three historical schemes disagree about how to do that. Only one survived in general-purpose hardware. Separately, moving a value between widths has its own rules — truncation and sign extension — and they are a common source of bugs because the compiler applies them silently.

The notes lay out all three encodings and both width conversions. The bit patterns are mostly right; the overflow rule, the "reinterpret the bytes" explanation, and the `char` examples need correction.

## Unsigned encoding

Convert to binary and write the bits into the object. With eight bits, the pattern `1000 0001` is 129 because the top bit is just another power of two. There is no sign bit and no special case. This is the whole story for unsigned types.

Signed types are where the schemes diverge.

## Sign-magnitude

The high bit is a sign flag: 0 for positive, 1 for negative. The remaining bits hold the magnitude. The notes' whiteboard gives the 8-bit layout:

| Value | Bits | Value | Bits |
| --- | --- | --- | --- |
| +0 | `0000 0000` | −0 | `1000 0000` |
| +1 | `0000 0001` | −1 | `1000 0001` |
| +126 | `0111 1110` | −126 | `1111 1110` |
| +127 | `0111 1111` | −127 | `1111 1111` |

It is intuitive to read, which is why it was attractive early on. It is awkward to compute with. Adding two values of the same sign means adding magnitudes and then attaching the sign, with a separate overflow decision. Adding opposite signs means comparing magnitudes first to learn the sign of the answer. The hardware needs a subtractor even for addition.

The fatal flaw is two zeros. `0000 0000` and `1000 0000` both compare as zero, so every equality test needs a special case, and increments can step from −0 to +0 or the reverse depending on how the flag is handled. The range is also symmetric, −127 to +127, wasting a pattern on the second zero.

## Ones' complement

Positive values keep their sign-magnitude form. A negative value is formed by inverting every bit of the positive magnitude. The notes' table is correct:

| Value | Bits | Value | Bits |
| --- | --- | --- | --- |
| +0 | `0000 0000` | −0 | `1111 1111` |
| +1 | `0000 0001` | −1 | `1111 1110` |
| +126 | `0111 1110` | −126 | `1000 0001` |
| +127 | `0111 1111` | −127 | `1000 0000` |

Addition becomes simpler: add the bit patterns as ordinary binary, including the sign bit, then add the carry out of the top bit back into the low bit. That last step is the *end-around carry*. For example, `0111 1110` (126) + `1111 1110` (−1) gives `1 0111 1100`; dropping the leading carry yields `0111 1100`, and adding it back gives `0111 1101` (125).

Negation is cheap — one bitwise NOT — but the second zero survives, and end-around carry is an extra pass through the adder.

## Two's complement

A negative value is the bit pattern that, added to the positive magnitude, produces zero modulo 2^N. For eight bits the modulus is 256. The notes derive this by subtraction: −1 is `256 − 1 = 255 = 0xFF = 1111 1111`, and −2 is `256 − 2 = 254 = 0xFE = 1111 1110`. The notes then print `-> 0000 0010` after the second line; that is the magnitude 2 written out, not part of the stored pattern. The stored pattern for −2 is `1111 1110`.

The same result comes from a rule that needs no subtraction:

```c
neg = (~value) + 1;   /* invert every bit, then add one */
```

It works in both directions — applying it twice returns the original value. All the examples check out under MSVC:

| Value | 8-bit pattern | 32-bit pattern |
| --- | --- | --- |
| +126 | `0111 1110` | `00000000000000000000000001111110` |
| −126 | `1000 0010` | `11111111111111111111111110000010` |
| −1 | `1111 1111` | `11111111111111111111111111111111` |

Two's complement has one zero (`0000 0000`) and no `1000 0000` value with a positive counterpart. That freed pattern becomes the extra negative value: an 8-bit signed range is −128 to +127. This is the asymmetry the notes mention. It explains why `abs(INT_MIN)` is undefined behavior — there is no representable positive 128.

The payoff is arithmetic. The same adder handles signed and unsigned addition; negation is invert-and-increment; and overflow has a clean test.

### The overflow rule, stated correctly

The notes say to watch whether the sign bit "changes" and describe an XOR of the sign bits. That is not a usable test. The rule is:

> Signed addition overflows exactly when the two operands have the same sign and the result has the opposite sign.

Equivalently, the carry into the sign bit differs from the carry out of it. Adding operands of opposite signs never overflows — the magnitude of the result is at most the larger operand, so it moves *toward* zero, as the notes put it. Adding two positives can wrap negative, and adding two negatives can wrap positive. The notes' phrase "sign bit XOR, same gives 0, different gives 1" describes comparing the two *operand* signs, which only tells you whether overflow is *possible*; the result's sign is what decides it.

Under MSVC, with `signed char a = 127, b = 1;`, both operands promote to `int` and the addition yields `128`; only storing that result back into a `signed char` truncates it to −128.

### A caveat about the modulo explanation

Treating −1 as `256 − 1` is a good mental model for the byte pattern, but it is not what a C expression computes. Integer promotions happen first: both `unsigned char` operands in `0u - 1u`-style code become `int`, so the subtraction is performed at `int` width and yields `0xFFFFFFFF`, not `0xFF`. MSVC prints 4294967295 for `(unsigned)(unsigned char)0 - (unsigned char)1`. To see the 8-bit wrap you must convert the result back:

```c
unsigned char z = 0, one = 1;
unsigned char wrapped = (unsigned char)(z - one);   /* 0xFF */
```

The modulo arithmetic describes the representable range of the *destination type*, not the width at which the expression is evaluated.

## Truncation: wide to narrow

Assign a larger integer to a smaller one and the high-order bits are dropped. On MSVC, `int big = 0x12345678;` assigned to a `char` keeps `0x78`, which is 120 whether you read it as `char` or `unsigned char`, because bit 7 is clear.

Two details the notes gloss over matter in practice:

- Converting an out-of-range value to a **signed** type is implementation-defined in C, not a guaranteed bit copy. MSVC keeps the low byte, which is why the example works here. `unsigned char` conversion is defined as reduction modulo 2^8.
- A truncation of a constant triggers a diagnostic only at a raised warning level: `/W4` reports `C4305` or `C4244`; the default `/W3` may say nothing.

The notes add that you can assign the same binary pattern to either a signed or an unsigned variable and read the top bit as sign or as data. That conflates two different operations. *Converting* a value to another integer type changes the value when it does not fit; it does not reinterpret the stored bits. To make the same byte pattern mean a different value you must change the type of the *expression that reads it* — for example by copying into an `unsigned char` object, or by using `memcpy` into an object of the other type. The stored byte is unchanged either way, but the value comes from the type.

## Sign extension: narrow to wide

Widening is the reverse problem, and the result depends on the signedness of the *source type*. The notes give three cases. On MSVC x86-64, where plain `char` is signed, all three check out:

```c
char ch1 = 129;          /* stored byte 1000 0001, value -127 */
int ddf = ch1;           /* 0xFFFFFF81 */

char ch1b = 123;         /* stored byte 0111 1011, value 123 */
int ddf1b = ch1b;        /* 0x0000007B */

unsigned char ch2 = 129; /* stored byte 1000 0001, value 129 */
int ddf2 = ch2;          /* 0x00000081 */
```

The first example is the trap. `129` does not fit in a signed 8-bit type, so the initialization itself is an implementation-defined conversion; MSVC stores `0x81`, which read as signed is −127. Widening that value to `int` replicates the top bit, producing `0xFFFFFF81`. The third line stores the identical byte `0x81` in an `unsigned char`, where it means 129, and widening fills with zeros to produce `0x00000081`. Same byte, different source type, different result.

This depends on `char` being signed. That is an implementation choice: MSVC treats plain `char` as signed on x86 but unsigned on ARM, and the `/J` option makes it unsigned on x86 as well. Under `/J`, `char ch1 = 129` is +129 and `ddf` becomes `0x00000081`. When the sign matters, write `signed char` or `unsigned char` explicitly.

### Integer promotions, not just extension

The notes say a `char` is extended to `int` before arithmetic. The precise rule is the *integer promotion*: any integer type narrower than `int` is converted to `int` if `int` can represent all its values, otherwise to `unsigned int`. On MSVC both `char` and `unsigned char` promote to `int` — `unsigned char` because its full 0–255 range fits in `int`. So in `char + int` the `char` operand is promoted, sign-extended if it is `signed char`, and only then is the addition performed. Converting the result back to `char` truncates again.

That promotion step is why the "assign the bytes" mental model fails: the compiler converts the *value*, and the conversion is fixed by the source type before any operation runs.

## Worked example: printing a value and its negation in binary

The attachment asks for a program that prints a signed value and its negation bit by bit. The direct version right-shifts a negative `int`, which is implementation-defined in C. Use an unsigned type for the shifts instead:

```c
#include <stdio.h>

static void print_bits(unsigned int v)
{
    for (int i = 31; i >= 0; --i)
        putchar((v >> i) & 1u ? '1' : '0');
}

int main(void)
{
    int n = 136;
    int neg = (~n) + 1;              /* -136 */
    print_bits((unsigned int)n);     /* 00000000000000000000000010001000 */
    putchar('\n');
    print_bits((unsigned int)neg);   /* 11111111111111111111111101111000 */
    putchar('\n');
    return 0;
}
```

The cast from `int` to `unsigned int` is well-defined: it reduces modulo 2^32, preserving the bit pattern. The attachment instead masks with `0x7fffffff` and prints the sign bit separately to avoid shifting a negative value. That works, but it hard-codes a 32-bit `int`; the unsigned version follows `sizeof(unsigned int)` and needs no special case.

## Debugging note

The closing remark in the notes says that in a Release build a breakpoint may have no machine code to attach to because the optimizer removes the code. That is accurate: at `/O2` the compiler can eliminate a local variable entirely, fold a computation into a constant, or inline a function away, leaving no instruction sequence for the source line. When you need to inspect intermediate bit patterns, build with `/Od` or use a Debug configuration.

The attachment also contains exercises on hexadecimal fractions, type widths, float bit patterns, and printing a hollow rhombus. Those belong with the base-conversion, integer-type, floating-point, and loop-control articles respectively; they are not part of integer encoding.
