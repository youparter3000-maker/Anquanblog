---
title: "Positional Notation, Then Character I/O"
description: "Why each digit is worth more than its face value, how binary maps to hex in groups of four, and the C input functions you should and should not use."
slug: positional-notation-and-character-io
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T15:25:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Types of Arithmetic Data"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mv1GwxxyniVIx8knmckc7ZYcnzb"
    accessed: "2026-12-14"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: formulas written as plain text instead of LaTeX, binary64 premise for the floating-point comparison example, %d and %u format contract, getchar and EOF, separate fgets, gets_s and scanf examples with return checks, and fgets plus strtol for integer input."
---

Two topics that look unrelated but share a root: both are about what a sequence of symbols actually means. A digit's meaning depends on where it sits. A character read from input has two meanings — a byte and a status — and confusing them is a common bug.

## Place value

In `39`, the `3` is not worth 3. It is worth 30. The `9` is worth 9. The multiplier each digit carries is its **place value**, and the place value depends on position, not on the digit.

The rule is mechanical: for a base-*b* number with digits `d_n ... d_0`, the value is

```
value = d_n * b^n + d_(n-1) * b^(n-1) + ... + d_1 * b^1 + d_0 * b^0
```

or, in summation form, `value = sum over i from 0 to n of d_i * b^i`.

So `39` in base 10 is `3 * 10^1 + 9 * 10^0`. The place values are 10 and 1.

For fractional digits the exponent goes negative. In `10.2`, the `1` has place value 10, the `0` has 1, and the `2` has `10^-1 = 0.1`.

The same rule works in binary. In `10.1`, the first `1` has place value `2^1 = 2`, the `0` has `2^0 = 1`, and the trailing `1` has `2^-1 = 0.5`. So `10.1` in binary is 2.5.

Nothing about this is special to any particular base. Base 10 is a habit, not a law — it comes from having ten fingers, and the arithmetic would work identically in base 7 or base 60.

## Binary to hex in groups of four

Four binary digits cover exactly sixteen combinations, and one hex digit covers exactly sixteen values. That coincidence is why conversion between them is a grouping operation rather than an arithmetic one.

Take `10101100.01010011`:

```
1010 1100 . 0101 0011
 A    C    . 5    3
```

Group from the binary point outward in fours, pad with zeros on the outside, and read each group as one hex digit. The result is `0xAC.53`.

Check it: `1010` is 10, which is `A`. `1100` is 12, which is `C`. `0101` is 5. `0011` is 3. No arithmetic, just a lookup.

The decimal values confirm it: `0xAC` is 172, and `10101100` in binary is 172. The fraction `0.01010011` is 83 / 256 = 0.32421875, and `0x53 / 256` is also 0.32421875. Same number.

This is why hex is the working notation for anything bit-oriented. Converting binary to decimal requires computing powers and summing; converting binary to hex requires counting to four.

## Decimal fractions to binary

Going the other way is less tidy, because the algorithm is different for the integer and fractional parts.

For the integer part, divide by 2 repeatedly and read the remainders bottom to top. For the fractional part, multiply by 2 repeatedly and read the integer parts top to bottom.

`0.625` as an example:

```
0.625 × 2 = 1.25   → 1   (carry 0.25)
0.250 × 2 = 0.50   → 0   (carry 0.50)
0.500 × 2 = 1.00   → 1   (carry 0.00, stop)
```

Reading the integer parts top to bottom gives `0.101`. Verify: `1 * 0.5 + 0 * 0.25 + 1 * 0.125 = 0.625`.

The process terminates when the fractional part reaches zero. Many decimal fractions do not — `0.1` in binary is `0.0001100110011...`, repeating forever. A binary floating-point type stores only a fixed number of significant bits, so `0.1` is rounded to the nearest representable value. On the common binary64 `double`, the rounded value of `0.1` plus the rounded value of `0.2` is not equal to the rounded value of `0.3`, which is why `0.1 + 0.2 == 0.3` is false in that type. That example depends on the representation, the rounding, and how the compiler evaluates the expression; it is not a law about all floating-point types.

The practical rule is narrower than "never compare floats for equality". Values that are exact in binary, such as `0.5`, `0.25`, or small integers, compare equal reliably. For values that were rounded, compare with a tolerance that suits the magnitude, or compare the exact integers or rationals instead of the floats. A tolerance needs care too: it must be larger than the accumulated rounding error and smaller than the difference you are trying to detect.

## Character output

Three functions cover most of what you need to print text.

```c
putchar('A');          // one character to stdout
puts("I Love China");  // a string plus a newline
printf("%d\n", 42);    // formatted output
```

`putchar` takes an `int`, not a `char`, and returns an `int`. Both matter — see the input section for why.

`puts` appends a newline and does not format. `fputs` does not append a newline. Choose based on whether you want the line terminator.

`printf` is the general case. Its format specifiers are worth knowing cold:

| Specifier | Type | Output |
| --- | --- | --- |
| `%d` | signed integer | decimal |
| `%u` | unsigned integer | decimal |
| `%o` | unsigned integer | octal, no prefix |
| `%x` | unsigned integer | lowercase hex |
| `%X` | unsigned integer | uppercase hex |
| `%c` | `int` (a character) | single character |
| `%s` | `char *` | string up to NUL |
| `%f` | `double` | fixed-point decimal |
| `%e` | `double` | scientific notation |
| `%E` | `double` | scientific, uppercase |

Two traps. `%d` expects an `int`, and `%u` expects an `unsigned int`. Passing an `unsigned int` above `INT_MAX` to `%d` is undefined behavior; it may print a negative number because the bits are read as a signed value, but nothing guarantees that. The format and the argument type must match. And `%f` takes a `double`, not a `float` — passing a `float` works only because of default argument promotion, which converts it to `double`, and the same promotion does not happen in `scanf`.

## Character input

```c
char i;
i = getchar();
```

This compiles and it is wrong. `getchar` returns `int`, and the reason is `EOF`, which is a negative value, conventionally -1. If you store the result in a `char` and `char` is signed, the byte `0xFF` reads as -1, indistinguishable from end of file. Whether that collision happens depends on the implementation: on MSVC plain `char` is signed, so it does; on a platform where `char` is unsigned, `EOF` cannot be represented in a `char` at all, and the comparison against `EOF` may never become true.

The correct form:

```c
int c;
while ((c = getchar()) != EOF) {
    putchar(c);
}
if (ferror(stdin)) {
    // a read error occurred; this is not a normal end of input
}
```

`c` must be `int`, and the assignment must be parenthesized so the comparison happens after it. `EOF` tells you the stream ended; `ferror` tells you whether it ended because of a read error rather than normal end of input. Both are worth checking when the result matters.

## String input and the gets problem

```c
char account[20];
gets(account);   // do not use
```

`gets` has no way to know the buffer size. It reads until a newline and writes past the end of any buffer that is too small. There is no length parameter, so there is no fix — the function cannot be made safe. `gets` was removed from the C standard in C11, not merely deprecated; code that calls it is no longer standard C, and modern toolchains warn or refuse to compile it.

Three replacements, in order of preference. Each is a separate alternative; run only one of them for a given read, because each call consumes input.

```c
// 1. fgets — portable, bounded, keeps the newline if it was read
char account[20];
if (fgets(account, sizeof account, stdin) != NULL) {
    account[strcspn(account, "\n")] = '\0';   // strip the newline
}
```

```c
// 2. gets_s — C11 Annex K, optional, bounds-checked
char account[20];
gets_s(account, sizeof account);
```

```c
// 3. scanf with a width — the width must match the buffer
char account[20];
if (scanf("%19s", account) == 1) {   // 19, not 20: leave room for the NUL
    // account holds one word
}
```

`fgets` is the default choice. It is in every C library, it never overflows, and it has exactly one wart: it keeps the trailing newline when one was read. That is why the `strcspn` line is there. Note the "when one was read": if the line is longer than the buffer, `fgets` fills the buffer and leaves the rest of the line in the input stream for the next call, and the buffer may contain no newline at all. Always check the return value, and loop if you need the whole line.

`gets_s` is the standardized replacement but it lives in Annex K, which is **optional**. MSVC implements it; glibc does not. It also behaves differently from `gets` on error: if no characters can be read before a newline, or if the line does not fit, it invokes the constraint handler, which by default aborts the program. Using it locks you to a subset of platforms.

The `scanf` form works but the width is easy to forget, and forgetting it is the same bug as `gets` with extra steps. If the width does not match the buffer, you have reintroduced the overflow. `%s` also stops at the first whitespace character, so it reads one word, not one line.

## Reading typed values

```c
int iInt;
scanf("%d", &iInt);
```

The `&` is required. `scanf` writes through the pointer, so it needs an address. Omitting it passes the value of an uninitialized variable where a pointer is expected, which is undefined behavior; the compiler may warn, but the program is already wrong.

Two more things to watch:

- `scanf` returns the number of items successfully converted, or `EOF` if input fails before the first conversion. A return of 1 means the item was converted, 0 means the input did not match the format, and `EOF` means the input ended. On a matching failure, `scanf` reads and discards the characters that could not be converted, so they do not stay in the buffer; what happens to the rest depends on where the match failed, and some prefix may already have been consumed. The stream is left at the offending character, and the next `scanf` will meet it again.
- `%s` in `scanf` stops at whitespace and has no width limit unless you give one. `scanf("%s", buf)` is as unsafe as `gets`.

`scanf("%d", ...)` is not a line validator. It skips leading whitespace, accepts a sign and digits, and stops at the first character that cannot continue the number. Input like `55abc` converts `55` and leaves `abc` in the stream. A number too large for `int` is undefined behavior, not a saturating result. For anything a user types, read the whole line with `fgets`, then parse it with `strtol` or `strtoll`, check `endptr` for trailing characters, and check `errno` and the range against `INT_MIN` and `INT_MAX`.

## What to remember

Place value is one rule, applied in any base. Binary to hex is grouping in fours, not arithmetic. And on input: the return type of `getchar` is `int` for a reason, and `gets` no longer exists in the language you are writing.
