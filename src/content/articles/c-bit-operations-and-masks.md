---
title: "C Bit Operations: Masks, Shifts, and Byte Extraction"
description: "How AND, OR, XOR, and shifts change individual bits, why masks need unsigned types, and how to count, clear, set, and extract bits without off-by-one mistakes."
slug: c-bit-operations-and-masks
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:32:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Bits, Heap, and Files"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/T6z4wuSHriH025kREPZcpfU6nlt"
    accessed: "2026-12-17"
corrections: []
---

A byte is normally eight bits, and C lets you work on those bits directly. The notes cover the operators, give truth tables, and attach 28 bit exercises. This article keeps the operator rules and works through the exercise families. Dynamic memory and file I/O are in companion articles.

## The operators

| Operator | Meaning | Rule |
| --- | --- | --- |
| `&` | bitwise AND | result bit is 1 only when both bits are 1 |
| `\|` | bitwise OR | result bit is 1 when either bit is 1 |
| `^` | bitwise XOR | result bit is 1 when the bits differ |
| `~` | bitwise NOT | flips every bit of the operand |
| `<<` | left shift | shifts left, fills low bits with 0 |
| `>>` | right shift | for unsigned values fills high bits with 0; for signed negative values the result is implementation-defined |

The notes' truth tables are right. AND with 0 clears; AND with 1 keeps. OR with 1 sets; OR with 0 keeps. XOR with 0 keeps; XOR with 1 flips.

A key point the notes state only informally: these operators work on the **value representation**, not on decimal digits. `0x12345678 & 0xff` is 0x78 because the low eight bits are kept.

## Masks and bit numbering

A mask is an integer whose bits select positions. Choose the mask by the operation:

- Clear a bit or group: `value &= ~mask`.
- Set a bit or group: `value |= mask`.
- Flip a bit or group: `value ^= mask`.
- Extract a group: `(value >> shift) & group_mask`.

The notes' `uint32_t uBridgeNumber = ~(1);` gives `0xFFFFFFFE` on MSVC: `1` is an `int`, `~1` is `-2`, and converting to `uint32_t` produces the expected pattern. Write `~(1u)` or `UINT32_C(1)` to say what you mean. For a 32-bit mask, use `uint32_t` from `<stdint.h>`; signed shift behaviour is a common source of surprises.

Bit numbering needs care. The notes ask for "the 15th and 16th bits" and use `0x0000C000`. That mask sets bit positions 14 and 15 when numbered from zero at the least significant bit — the 15th and 16th bits when numbered from one. State which convention you use. In a test build, printing the set positions of `0x0000C000` produced `15 14` in zero-based numbering.

## Shifts

The notes describe left shift as filling with zeros and right shift as filling with the sign bit for signed values. On MSVC 14.39, `-8 >> 1` printed `-4`, which is an arithmetic shift. The C standard leaves right-shifting a negative value implementation-defined, so use an unsigned type when you want a logical shift: `(uint32_t)-8 >> 1` printed 2147483644.

Left shift is a fast multiply by a power of two only while the value fits. For unsigned integers overflow wraps modulo 2^32 for a 32-bit type; for signed integers left-shifting into the sign bit is undefined behaviour. The exercises that ask for `*2` and `*8` should therefore use `uint32_t` and print with `%u`, not `%d`.

## Exercises 1–12: clear, set, and flip

The first twelve prompts differ only in which bits they touch. The masks from the notes and worksheet are:

| Bits (one-based) | Zero-based positions | Mask |
| --- | --- | --- |
| lowest | 0 | `0x00000001` |
| highest of 32 | 31 | `0x80000000` |
| low 4 | 0–3 | `0x0000000F` |
| high 4 | 28–31 | `0xF0000000` |
| 15th and 16th | 14–15 | `0x0000C000` |
| all | 0–31 | `0xFFFFFFFF` |

Apply `&= ~mask`, `|= mask`, or `^= mask` according to the task. For "all bits clear" use `value = 0`; for "all bits set" use `value = 0xFFFFFFFFu`.

Two comments in the notes suggest clearing the low bit with `value >> 1; value << 1;`. The two statements as written have no effect on `value`; you would need `value = (value >> 1) << 1`, which still loses the original low bit only when assigned back. `value &= ~1u` is clearer and works for signed values too.

## Exercise 13: complement zero and minus one

`~0` is `-1` on a two's-complement machine, and `~-1` is `0`. The worksheet writes:

```c
int32_t uInputNumber;
scanf("%u", &uInputNumber);          /* wrong conversion for a signed object */
printf("%#x", ~uInputNumber);
```

`%u` is for `unsigned int`; use `%d` to read an `int32_t` on this implementation, or use `SCNd32` from `<inttypes.h>`. Print with `%x` after converting the result to unsigned if you want the bit pattern: `printf("%#x\n", (unsigned)~value)`.

The lines numbered 18–21 in the worksheet (`536870912`, `536920064`, and so on) are bare constants between exercises, not code.

## Exercises 15–19: flipping selected bits

Flipping a bit is always `value ^= mask`. The worksheet's longer versions extract the bits, apply `~` to a small temporary, and shift the result back. That works for the low four bits but is easy to get wrong: `uint8_t utest = (~uleft) << 4;` narrows the complement of a `uint8_t` before shifting, and a `uint16_t` temporary cannot hold a 32-bit complement. Use a mask of the same width as the value and one XOR.

## Exercises 20–22: extracting bits

Isolate the wanted bits with AND, then move them down:

```c
unsigned high = (value & 0x80000000u) >> 31;    /* top bit, 0 or 1 */
unsigned high4 = (value & 0xF0000000u) >> 28;   /* top four bits */
unsigned bits14_15 = (value & 0x0000C000u) >> 14;
```

The worksheet uses the same masks. Printing a `uint32_t` with `%d` is a format mismatch; use `%u` or `PRIu32`.

## Exercise 23: counting zero bits

The posted loop stops when the value reaches zero:

```c
while (uInputNumber != 0) {
    if ((uInputNumber & 1u) == 0) ++uZeroCount;
    uInputNumber >>= 1;
}
```

That counts only zeros below the highest set bit. For the value `5` (`...0101`) it printed 1; the full 32-bit representation has 30 zeros. If "binary representation" means the whole `uint32_t`, loop over a fixed width:

```c
int zeros = 0;
for (unsigned i = 0; i < 32; i++)
    if (((value >> i) & 1u) == 0) zeros++;
```

For `5`, that prints 30. If you mean the shortest representation without leading zeros, keep the original loop and say so.

## Exercises 24 and 25: multiply by shifting

`value << 1` and `value << 3` multiply by 2 and 8 for unsigned values, modulo 2^32 when bits fall off the top. Keep the result in `uint32_t` and print it with `%u`; the worksheet assigns to `uint32_t` but prints with `%d`, which is a format mismatch.

## Exercises 26–28: count differing bits

The direct expression is `uint32_t diff = a ^ b;` followed by a popcount loop:

```c
int count = 0;
while (diff) { count += (int)(diff & 1u); diff >>= 1; }
```

For inputs 1 and 2, `diff` is 3 and the count is 2. The worksheet instead converts both numbers to strings of `'0'` and `'1'` by repeatedly shifting right, then compares the strings. It stores least-significant bits first, so the comparisons line up correctly, and missing higher positions act like leading zeros. The function prints the differing characters but never prints the count the prompt asks for. It also copies an `int`; right-shifting a negative `int` is implementation-defined, so pass `uint32_t` values.

The high-16 and low-16 variants simply mask first: `a & 0xFFFF0000u` and `a & 0x0000FFFFu`, then shift the high half down by 16 before comparing.

## Checklist

- Use unsigned types for masks and shifts; the width must be explicit.
- A mask clears with `&= ~m`, sets with `|= m`, flips with `^= m`.
- State whether bit 0 is the lowest bit or the first bit.
- Count a fixed number of bits if leading zeros matter.
- Shifting into the sign bit of a signed integer is undefined; wrapping an unsigned value is not an arithmetic multiply.
- Match the `printf` conversion to the type: `%u` for `uint32_t` on MSVC, or the `PRIu32` macro.
