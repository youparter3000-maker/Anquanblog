---
title: "Identifiers, Integer Math, and Format-String Contracts"
description: "Learn how C declarations, integer arithmetic, and printf or scanf formats fit together, and how to diagnose the mismatches the compiler misses."
slug: c-identifiers-integer-math-and-format-strings
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-14T16:35:53.000Z"
updatedAt: "2026-12-14T16:35:53.000Z"
sources:
  - title: "变量常量，运算符，格式化输入输出"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/OOKSwHOMFibV3qkxCvmc8kl8nIg"
    accessed: "2026-12-15"
corrections: []
---

A declaration reserves an identifier and a typed object. `printf` and `scanf` connect those objects to text. A compiler checks the declaration itself, but an ordinary `printf("%d", x)` call is not automatically checked against the type of `x`. The format string is a contract: the programmer has to specify the type correctly. This is why arithmetic exercises and format-string exercises belong in the same note.

## Names, declarations, and initialisation

An identifier is a name, such as `iStuCount`. It is not interchangeable with a variable: a variable is an object referred to by that name. C distinguishes letter case. Some underscore-prefixed identifiers are reserved, so use `nCount`, not `_count` or `__count`, for an ordinary variable.

| Identifier | Valid syntax? | Reason |
| --- | --- | --- |
| `a89c`, `_n89`, `n_ch8`, `OkBang` | Yes | Digits are allowed after the first character. |
| `9Adbe`, `875` | No | Cannot start with a digit. |
| `?n`, `n&98`, `n#*ch`, `*n8` | No | `?`, `&`, `#`, `*`, and space are not identifier characters. A backslash is not an identifier character either. |
| `int`, `float` | No | Keywords have another role in the grammar. |

`_n89` is a valid identifier, not a recommendation for naming style. Hungarian-style prefixes such as `i` in `iStuCount` do not change the type. That is `int` because of the declaration, not because the name starts with an `i`.

A declaration can introduce several objects and optionally give each one an initialiser:

```c
int iTest;
int iTest1 = 5;
int iTest2, iTest3, iTest4 = 10;
```

Only `iTest4` has an initialiser in the last line. `iTest2` and `iTest3` are identical in that respect to `iTest`. MSVC's x86 defaults use four bytes for `int`, but the language does not prescribe four bytes universally. In the trace below, take the width from the first table in [Integer Types, Ranges, and Why Your Values Wrap](/articles/c-integer-types-and-truncation/#the-types-and-their-widths), which is the Windows/MSVC platform these exercises use.

```c
int i = 9;       // reserve an int object and initialise it with 9
int iTest;       // reserve an int object; its value is indeterminate
i = 39;          // assign to the existing object
int n2 = i;     // reserve an int for n2, initialised with the value of i
long answer = 42L;
```

The first `int` before `i` declares a new object. `i` alone is an expression naming an existing object. `i = 39` modifies it. Using identifiers that do not resolve, or giving conflicting declarations for one identifier, are separate errors. A syntax error can produce a red marker in an IDE, but so can semantic or type errors. The colour alone does not diagnose the problem.

For names, the source uses type prefixes followed by PascalCase words. `int iStuCount = 0;` is one example. `fWigth`, `nHeight`, `chHp`, `dblCountOfHero`, `dblHeigtOfHero`, `nAttack`, and `sNBlood` follow that house style when the prefix is taken from the variable's intended type. The original corrections `dblheigtofhero` → `dblHeigtOfHero`, `NATTACK` → `nAttack`, and `snBLOOD` → `sNBlood` preserve its intended spellings. In a normal project, fix typos such as `fWigth` → `fWidth` and `dblHeigtOfHero` → `dblHeightOfHero`; also use the standard `sn` prefix for a signed size, `f` for `float`, and `c` for `char` when declaring those types. Do not declare `short` and label it `sn` as a type abbreviation. The coding standard is a convention; it cannot change the declared type or repair a misspelled name.

## Literals, integer division, and sequencing

A literal's token type is separate from its value. `0` is a signed zero literal, `12u` is an `unsigned int` literal, and `12ll` is a `long long` literal. Lowercase suffixes and corresponding uppercase forms denote the same types. A floating literal such as `3.14f` has type `float`; without the `f` suffix, it has type `double`. Converting a literal to another type does not change the source token. For example, `int n = 12u;` converts an `unsigned int` value to an `int` on assignment. The width required by `%u`, `%x`, `%o`, and their modifier forms therefore depends on the integer value being passed, not merely on how the source token looks.

For positive integers `a`, `b`, C gives separate operators for the quotient and remainder:

```c
int a = 20, b = 11;
printf("%d %d\n", a / b, a % b);  // 1 9
```

The identity is `a == (a / b) * b + a % b`. When both operands are nonnegative, `/` discards the fractional part: `20 / 11` is `1`, leaving `9`. `%` is the remainder from that division, not a percentage operator. Negative operands require a separate division rule: the result rounds toward zero and the remainder has the sign of the dividend unless it is zero. Floating-point operands do not support `%`; use `fmod` from `<math.h>` for a floating remainder. Both `b` and the remainder operation require a nonzero divisor. C signed division of the smallest value by `-1` is another edge case to avoid, since it is not a representable result.

Arithmetic operators include `+`, `-`, `*`, `/`, and `%`, along with the unary forms `+a`, `-a`, `++a`, `a++`, `--a`, and `a--`. On signed types, increment or decrement outside the representable range is undefined. On unsigned types it wraps.

Prefix increment modifies its operand before the expression's value is produced; postfix increment yields the old value and then modifies the operand. This statement is not an execution order for every subexpression of a statement:

```c
int n = 9;
int n2 = 4;
int n3 = ++n + n2;
```

The prefix increment supplies the new value of `n`, so `n3` becomes `10 + 4`, or `14`, and `n` is `10`. Expressions in separate full expressions have a defined order relative to one another. Two separate reads of `i` printed in one function call argument list would not, and `printf("%d %d", i, ++i)` is undefined when the read and the unsequenced modification are ordered that way. Do not use that expression as a shortcut or as an exercise with a unique answer.

Parentheses override the grouping of ordinary operators. `(a + b) * c` is not `a + b * c`. Parentheses do not turn a sequencing violation into defined behavior.

## An expression trace, step by step

Use four-byte `int`, two's-complement representation, and nonnegative right shift in this trace. These are the Windows/MSVC settings for the example. A separate C program run on that platform confirms the intermediate values; it does not establish that every signed representation or another platform gives the same operations.

```c
int n = 9;
int n2 = 4;
int n3 = ++n + n2;
n += n * n2 - n3;
n2 -= --n + n / 2 - n3 % 5;
```

The second compound assignment uses the `n` left by the first. It is not evaluated from an old copy of that `n`. Multiplication, division, and remainder bind more tightly than addition and subtraction.

| Line after execution | `n` | `n2` | `n3` | Arithmetic that produces the change |
| --- | ---: | ---: | ---: | --- |
| `int n = 9;` | 9 | indeterminate | indeterminate | `n` is initialised, but `n2` has not been declared yet. |
| `int n2 = 4;` | 9 | 4 | indeterminate | Initialise `n2` after its declaration. |
| `int n3 = ++n + n2;` | 10 | 4 | 14 | Increment `n` to 10; `10 + 4 = 14`. |
| `n += n * n2 - n3;` | 36 | 4 | 14 | Right-hand side: `10 * 4 - 14 = 26`; `10 + 26 = 36`. |
| `n2 -= --n + n / 2 - n3 % 5;` | 35 | -44 | 14 | Decrement `n` to 35; `35 + 35 / 2 - 14 % 5 = 35 + 17 - 4 = 48`; `4 - 48 = -44`. |

The first compound assignment is not `n = n + n * n2 - n3` followed by another increment. The original trace gets the first assignment's result `36` right, then loses the result of the decrement. After `--n`, the left operand is `35`, not `36`. The final value of `n2` is `-44`: a negative value, not an expression for the magnitude `44`.

## printf: what the format tells the library to read

`printf("%d", x)` is a source-level call, not a concrete byte encoding. The `%` introduces a conversion specification. The library turns that specification into a description of the argument it consumes. A variable `int` goes through the variadic argument rules; a `float` is promoted to `double`. The format must then expect the type that was passed after those promotions. `%d` expects an `int`, not “a number of any width”. With a mismatched type or too few arguments, the call's behaviour is undefined. On a typical x86-64 System V ABI, passing an `int` `x` while printing `%f` causes the library to take its value from floating-point argument registers, not convert `x` to a `double`. The output may not resemble `x` at all. MSVC's Windows x64 ABI takes floating arguments from the integer-argument register sequence instead, so this mistake can look plausible there. Correctness still depends on the declared C types, not on that difference. Also do not test this with the same object as both an argument and a destination in the same unsequenced call such as `printf("%d", x = 5, ++x)`.

The basic conversions below are for `printf`. A conversion of an unsigned operand gives the unsigned representation, even if the argument was declared with a signed type whose bit pattern is being reinterpreted.

| Conversion | Argument expected by `printf` | Result |
| --- | --- | --- |
| `%d`, `%i` | `int` | Signed decimal. The two specifiers have the same output meaning. |
| `%u` | `unsigned int` | Unsigned decimal. |
| `%o` | `unsigned int` | Unsigned octal, without a prefix. |
| `%x`, `%X` | `unsigned int` | Unsigned hexadecimal, with lower or upper case digits. |
| `%c` | `int`, converted to `unsigned char` when printed | One character. |
| `%s` | `char *`, pointing to a NUL-terminated string | Characters before the NUL terminator. |
| `%f`, `%F` | `double` | Fixed-point notation, default six digits after the decimal point. |
| `%e`, `%E` | `double` | Scientific notation, default six digits after the decimal point. |
| `%g`, `%G` | `double` | General format: fixed or scientific, controlled by the value and precision. |

The simplest answer to what `printf` does is: convert supplied values to characters and write them to its output stream, normally the console when that stream is attached. The specifier must match the argument. A `%d` that takes `int` must not be used for `float`, and `%f` does not explicitly convert an `int` to a scalar `double` before the call. For `float f = 3.04f; printf("%f", f);` the promoted argument is a `double`. An explicit cast `(double)f` adds no change after the promotion. In contrast, `long double` is not promoted to `double`: use `%Lf` for it. The uppercase `L` length is distinct from the lowercase `l` in an integer conversion.

The conditional type rules for integer arguments as modified by a length modifier are the following. An unsigned conversion requires the corresponding unsigned variant of the indicated type.

| Length modifier | Conversion | Type required by `printf` |
| --- | --- | --- |
| `hh` | `%hhd`, `%hhu`, `%hho`, `%hhx`, `%hhX` | `int` or `unsigned int`; the result is converted to `signed char` or `unsigned char` respectively before printing. |
| `h` | `%hd`, `%hu`, `%ho`, `%hx`, `%hX` | `int` or `unsigned int`; converted to `short` or `unsigned short` before printing. |
| none | `%d`, `%u`, `%o`, `%x`, `%X` | `int` or `unsigned int`. |
| `l` | `%ld`, `%lu`, `%lo`, `%lx`, `%lX` | `long` or `unsigned long`. |
| `ll` | `%lld`, `%llu`, `%llo`, `%llx`, `%llX` | `long long` or `unsigned long long`. |
| `j` | `%jd`, `%ju`, `%jo`, `%jx`, `%jX` | `intmax_t` or `uintmax_t`. |
| `z` | `%zd`, `%zu`, `%zo`, `%zx`, `%zX` | Signed counterpart of `size_t` for signed conversions; `size_t` for unsigned conversions. |
| `t` | `%td`, `%ti`, `%tu`, `%to`, `%tx`, `%tX` | `ptrdiff_t` or its unsigned counterpart. |

Thus `%hd`, `%d`, `%ld`, and `%lld` all accept the same argument type `int` in cases where the value fits its signed range; their difference lies in the width the library treats the value as having. The broader receiving type does not make it legal to pass a `long long` to `%d`. Widths from the Windows/MSVC table are relevant here: `long` and `int` are both 32 bits, while `long long` is 64. On LP64 Linux or macOS, a `long` needs `%ld` and cannot be printed with `%d`. `sizeof` yields `size_t`, so its usual unsigned format is `%zu`; `<stddef.h>` supplies it. `ptrdiff_t` comes from `<stddef.h>` and is printed with `%td`. `<stdint.h>` provides `intmax_t`, `uintmax_t`, and exact-width types; `<inttypes.h>` supplies portable format macros such as `PRId64`.

Two strings must not be confused here: `l32d`, `l64d`, and the I-suffixed Microsoft format variants are not standard `printf` length modifiers. MSVC does accept I32/I64 for sized integer types in its own library; standard conversions use the `l`/`ll` columns above. For a pointer printed with `%p`, the argument must be `void *`; converting to `void *` is required instead of passing a pointer to an unrelated type or an integer.

### Width, precision, alignment, and fill

The output field consists of the converted characters, any sign or prefix they need, and optional padding. A **field width** is a minimum total width, not a limit on the characters a value needs. A **precision** limits the number of characters for `%s` or sets the number of digits after the decimal point for the relevant floating conversions. It is not the integer length in bytes. Read the following forms as a whole:

```text
%[flags][width][.precision][length]conversion
```

| Part | What it changes |
| --- | --- |
| `-` | Left-justifies in the field, replacing default right alignment. Padding goes on the right. |
| `+` | Puts a sign on nonnegative values of signed conversions; it does not force the same sign on unsigned conversions. |
| space | Requests a leading space instead of a `+` for nonnegative signed values. `+` takes precedence if both are present. |
| `0` | Pads a numerical conversion with zeros on the left. `-` disables this; an explicitly supplied integer precision also disables it for integer conversions. Zeros are part of the field and come after any sign or base prefix. |
| `#` | Requests an alternate form: `0x`/`0X` prefix for a nonzero `%x`/`%X` value, and a leading `0` digit for `%#o` where needed. For floating output it guarantees a decimal point. |
| decimal width | Minimum printed width. |
| decimal precision after a dot | For `f`/`e`, digits after the decimal point; for `rs`, at most `r` characters; for integer conversions, minimum number of digits. |

The width is shared across the *whole* conversion, so the fill and alignment apply to the sign and prefix as well. For a signed decimal conversion with zero padding, the sign precedes the zeros: `-12` in width four with `%04d` prints `-012`. Zero-padding an unsigned conversion does not perform a conversion to a different type: `printf("%08x", u)` pads the output of a correctly typed `unsigned int u`. `%l32d` and `%l64d` are not legal replacements for choosing the correct integer type.

These examples show the effects of width and precision on one string:

```c
printf("the string is:%10sKeji\n", "FengMing");    // the string is:  FengMingKeji
printf("the string is:%-10sKeji\n", "FengMing");   // the string is:FengMing  Keji
printf("the string is:%10.2sKeji\n", "FengMing");  // the string is:        FeKeji
printf("the string is:%-10.2sKeji\n", "FengMing"); // the string is:Fe        Keji
```

The first two print eight bytes in a ten-character field. The third and fourth first reduce those eight bytes to `Fe` with precision two, then place the two remaining characters in the ten-character field. `%10.2s` does **not** print ten characters of the string and does not use the decimal point as a decimal-place setting.

If the field is wider than required, the extra spaces are added. In the source's spelling of the row for `200` followed by `100`, a tab separator does not pad to 10 or to any fixed standard column count. Like other whitespace, its output alignment depends on the current output column. `\t` is the backslash sequence for a tab character; `/t` is a slash followed by `t`, not a control character.

### The integer and floating format tests

The exact output below assumes the MSVC Windows integer widths. Where a result depends on argument values or the platform, the example makes that dependence explicit.

**Unsigned and signed representations.** `%x` and `%X` only change how the hexadecimal digits are written. The printed forms are not C source literals: `printf` octal output does not use an `0o` prefix, and `printf` hexadecimal output uses `0x` or `0X` when requested. For `unsigned int u = 100u;`, `printf("%x %#x %#X %o %#o", u, u, u, u, u)` prints `64 0x64 0X64 144 0144`. The `#` adds the prefix for nonzero hexadecimal and the leading digit for octal; the latter is not a separately printed two-character prefix. Decimal `%d`, `%i`, `%u`, `%o`, `%x`, and `%X` represent, respectively, 100, 100, 100, 144, 64, and 64 for this value.

`-1` assigned to an `unsigned int` becomes `4294967295u`, whose bit pattern is all ones. Passing that `unsigned int` with `%x` prints `ffffffff` on Windows; printing `-1` with `%d` prints `-1`. Both are valid uses if the actual argument types are correct. On that platform, `printf("%08x", 0x64u)` displays `00000064`. By contrast, `%#08x` allocates the two prefix characters inside the same eight-character field, producing `0x000064`. A literal percent sign is written `%%`; unlike a conversion, it consumes no argument.

**Floating numbers.** `31.4f` passes to `printf` as `double`. The common default behaviour is six digits after the decimal point for `f` and `e`. The source's `%.2e` example omits the scientific exponent in its printed answer: `printf("%.2e", 31.4)` would start with `3.14e+`, not end at `3.14`. The full default-format coefficient and exponent appear with `printf("%e", 31.4)` → `3.140000e+01`. With an 8-bit exponent field, MSVC uses three digits here: `3.140000e+001`. Both forms denote the same number; the number of exponent digits is not a universal constant. Similarly, the lowercase source examples `printf("%e", 3145.9)` and `printf("%g", 3145.9)` print `3.145900e+03` and `3145.9` on MSVC, respectively. `%f` prints `31.400000`, while `%.2f` prints `31.40`.

The `e` notation means the coefficient before `e` multiplied by ten raised to the signed exponent. `3.14e-02` is `0.0314`, not negative `0.0314`. `3.014e+02` is `301.4`; whitespace after the decimal point is not part of a floating literal. Neither `3.14f` in source nor `3.14` printed from a double is meant to identify an exact binary approximation of the real number 3.14.

`%g` chooses between `e`-style and `f`-style using the digit count and the value's exponent, so it does not always show as many characters as possible. It removes insignificant trailing zeros from the displayed fractional part and avoids a trailing decimal point unless `#` is used. With default precision, `314.5` stays `314.5`, but `0.0000314` changes to `3.14e-05`. `printf("%g", 3.14)` prints `3.14`. A literal `f` after a conversion produces the letter `f` in the output: `printf("%gf", 3.14)` shows `3.14f`. It did not silently turn the `f` into a second conversion. `%a` and `%A` are a separate hexadecimal floating-point notation for `double` or promoted `float`; they are not the hexadecimal integer `%x` format.

**Zero, prefix, and sign tests with integers.** For signed `int x`, `printf("%08d", x)` pads to eight characters, while `printf("%#x", u)` and `printf("%#X", u)` choose `0x` and `0X` on a nonzero unsigned value. `printf("%+i", x)` shows one sign for nonnegative signed values; `printf("%u", u)` does not become signed when a plus flag is requested, and unsigned conversions ignore that flag. For nonzero `u`, `printf("%-8x", u)` places the hexadecimal digits on the left of the field. `printf("%-08x", u)` also is left-aligned because `-` wins over `0`, even though the format contains an apparently contradictory flag. For a negative signed `int`, `printf("%+i", x)` retains a single minus. With `x = -10`, `%08d` prints `-0000010`: the minus counts toward the eight characters. With `x = 0`, `%#x` prints `0`, without a prefix, and `%#o` prints `0`. To test the zero/flag interactions, the preceding examples use correctly declared signed or unsigned integers.

### Printing types without a fixed printf width

These are additional format checks, not replacements for length modifiers on `printf`. Each is a different kind of formatting contract.

| Example with an appropriate argument | Expected output on the stated test platform | Why |
| --- | --- | --- |
| `printf("%.2f", 12.5)` | `12.50` | Two digits after the decimal point, not two significant digits. |
| `long double x = 3.5L; printf("%Lf", x);` | `3.500000` | `%Lf` consumes a `long double`. `%lf` for output still consumes a `double`. |
| `double x = 3.5; printf("%a", x);` | `0x1.cp+1` | `%a` formats the floating value in hexadecimal. The exponent uses decimal digits and it has a `p` separator, not the integer `%x` exponent notation. |
| `unsigned int u = 100u; printf("%hhd %hd", u, u);` | `100 100` | These values fit both signed tiny types. The conversions to those types happen before printing. |
| `int x = 0x12345; printf("%hhd %hd", x, x);` | `69 9029` | The format uses the low bits after conversion to the narrower signed type. `0x12345` truncated to eight bits is `0x45`, or 69; to 16 bits it is `0x2345`, or 9029. Passing a `short` or `char` to these `printf` conversions is not a substitute: they too are promoted to `int`. |
| `long long x = 100LL; printf("%lld", x);` | `100` | The argument type matches `%lld`. |
| `long x = 100L; printf("%ld", x);` | `100` | `long` matches `%l`, not the unmodified conversion. |
| `size_t x = sizeof x; printf("%zu", x);` | `4` on the test's 32-bit Windows build, `8` on the listed 64-bit targets | Do not infer the pointer width from the build-name digits; use `sizeof` and `%zu`. |
| `ptrdiff_t d = &b - &a; printf("%td", d);` | The difference in elements | For two elements of `char a[2], b[2]`, the test gives `2`. `<stddef.h>` supplies `ptrdiff_t`. |
| `wchar_t s[] = L"你好"; printf("%ls", s);` | `你好` | Use `%ls`, not `%s`, for a wide string; its availability also depends on the wide-character support of the target and the locale. |

`%zd`, `%td`, `%jd`, and their unsigned forms are not synonyms for each other. `%zd` requires the signed type corresponding to `size_t`; it does not mean “print a pointer size”. They are also not replacements for ordinary `%d` or `%i` input rules. For an example using a file offset rather than `ptrdiff_t`, `j` is right only if the expressed type really is `intmax_t`, which is `long long` with the particular MSVC setup in this note. Use the signed format for the stated type: a `size_t` variable is not an `int` or an `intmax_t` object. The actual `printf` result for `%t` is decimal integer text, not an inserted tab: `printf("\t%td", d)` has a tab from `\t` before the numeric field.

## scanf: parsing input into typed objects

`scanf` reads and converts input using a format; then it stores values through the supplied addresses. The address is `&object`, with a pointer type matching the conversion. `scanf("%d", &iInt)` reads a decimal `int` into `iInt`. Omitting `&` passes an `int` where a pointer is required, so the call does not have a defined meaning. `scanf` is a function call and treats that argument as an address value. It does not receive the output of `printf`; shell redirection and piping supply its input stream. A program can also call `printf` after reading to reproduce data for a reader, subject to the format contract.

| Input conversion | Argument required by `scanf` | What the matching conversion reads |
| --- | --- | --- |
| `%c` | `char *` | One character, **without skipping whitespace**. |
| `%s` | `char *` | A non-whitespace string, skipping leading whitespace, then storing a terminating NUL. Use a width or another bounded input method. |
| `%d` | `int *` | A signed decimal integer. |
| `%i` | `int *` | A signed integer with base chosen by the prefix: `0x` hex, ordinary leading `0` octal, otherwise decimal. `010` is 8, not 10. |
| `%u`, `%o`, `%x`, `%X` | `unsigned int *` | Unsigned conversions; their permitted input syntax matches the corresponding `strtoul` base. A leading minus can be present and yields a negated unsigned value modulo the result type's range. Input `-1` with `%u` yields `UINT_MAX`; input `144` with `%o` yields 100. |
| `%f`, `%e`, `%E`, `%g`, `%G`, `%a`, `%A` | `double *` | A floating number. A hex float uses a binary exponent: `0x1.8p+2` is 6. |
| `%lf` | `double *` | The same destination type as `%f` for numeric input. The lowercase `l` does not make the destination a `long double`. |

`%i` and `%f` do not mean the same thing in `scanf` as their counterparts do in `printf`, even when both formats refer to the same stored value. On **input**, `%i` looks for an arbitrary base through the prefix, while `%f` reads floating-point input. `%x` is anchored to the destination type on input: its uppercase form `%X` is an equivalent input conversion, not a way to print an input integer. Use one input conversion for an integer and the appropriate output conversion separately. Input `%a` is the hexadecimal floating input form, not an integer read. The appropriate narrow variants for `scanf` are demonstrated with `short` and `char` objects below. The `hh` conversion for input writes a `signed char`, and `h` writes a `short`; the lowercase `l` and `ll` respectively write `long` and `long long`. For unsigned variants, use `unsigned char`, `unsigned short`, `unsigned long`, or `unsigned long long`. For `scanf`, signed/unsigned specifiers and lengths identify the object's pointer type as well as the parse.

The minimum printf-like width notation and the `scanf` width notation differ. `scanf` is not left-aligned by `%5s` or `-5s`, and it has no precision modifier for `f`; in an input format `-`, `+`, `0`, `#`, and the decimal point are ordinary literal characters unless they belong to a numeric input sequence. A width such as the `19` in `scanf("%19s", name)` limits how many characters a single `%s` converts. It does not change the destination's type. It is not the 20-byte buffer's capacity: the extra byte belongs to NUL.

Character-entry code should not accidentally insert a literal into the input:

```c
#include <stdio.h>

int main(void)
{
    char ch;
    int n;
    if (scanf("%c", &ch) == 1)
        printf("%c\n", ch);
    if (scanf("%3d", &n) == 1)
        printf("%d\n", n);
    return 0;
}
```

For this program with console input, a user enters letters and digits and presses Enter; the program does not require the source tokens `cC` or `d` to be typed. `%3d` accepts up to three decimal characters. If it reads `1001` from `1001`, `n` receives 100 and the remaining `1` stays for the next conversion. A width is a limit on characters consumed, not a guarantee of range: the input still has to fit the object. If a value is unrepresentable, or the conversion expects a different target type, the call is not made safe by supplying a width.

### scanf's return value and failed reads

The return is the number of successful **assignments**, not the number of characters read or the number of values successfully printed by a later `printf`. It can be the number of arguments assigned so far. If input ends before any assignment with `EOF`; a matching failure before the first assignment returns zero. On a failed conversion, inspect the return before using the output variable. Uninitialised outputs can still hold garbage and successfully converted earlier outputs are assigned.

For `"12"` with `scanf("%d %d", &a, &b)`, the first number succeeds and the second conversion encounters end of input, so the call returns `1`. For `"abc"` with `%d`, no conversion occurs, so the return is `0`; the `a` does not match the input sequence and is not consumed by that failed numeric conversion. If one valid numeric conversion precedes a bad one in `%d %d`, the first is assigned; the remainder stays for recovery. Calling the same read again without skipping or otherwise handling a mismatched character can fail again. `scanf` skips leading whitespace before numeric `%d` input, so newlines left by earlier Enter keys often explain why a later value seems to appear without being typed. `%c` is the important exception because it does not skip that whitespace.

### Reinterpretation, truncation, and destination types

For `printf`, `%u` reinterprets the bit pattern; it does not make the C argument an unsigned object. For `scanf`, `%u` writes an unsigned object. These are not equivalent operations. Reading a number into an `int` and then printing it with `%u` is valid only if the `printf` argument really is an `unsigned int`. Use a union or the appropriate declared type to reinterpret bits, not a cast between mismatched variadic argument types. An ordinary value conversion is a separate operation, for example `unsigned int mask = (unsigned int)i;`; this yields a `mask` with the modulo conversion result, and does not change `i`.

For signed conversion to a narrow object through a `scanf` length modifier, the standard permits `%hd` to parse an `int`-size intermediate range and then convert to `short`; `%hhd` similarly reaches a `signed char` through an intermediate integer. This can differ from a library that directly limits the parsed value to the destination's range. Thus do not describe `%hd` in `scanf` as equivalently parsing into a `short` for every library: it is a format for writing a `short` with a specified conversion path. Perform range checks before trusting a variable to hold the intended value.

## Floating output, buffer limits, and platform-dependent strings

The common need is to output a computed or input floating value with the requested decimal form. `%f` chooses fixed decimal display and precision after the point. The following fragment prints the same stored `float` with different views. It does not reject input merely because it lies outside `float`'s range, so perform validation before committing a production parser:

```c
#include <stdio.h>

int main(void)
{
    float f;
    if (scanf("%f", &f) == 1) {
        printf("%f\n", f);       // input 3.14: 3.140000
        printf("%.2f\n", f);     // input 3.14: 3.14
        printf("%e\n", f);       // input 3.14: 3.140000e+000 on MSVC
    }
    return 0;
}
```

Use `%lf` when reading a `double` and `%Lf` when reading or printing a `long double`. Do not use `%a`/`%A` with an `int` in the hope of obtaining hexadecimal. For a pointer from `float *p = &f`, `<stdio.h>` can display it using `printf("%p\n", (void *)p)`. `%p` needs that pointer, not `%f` or an integer conversion. MSVC historically implements `%p` in a different pointer-printing style: `0040FFF4` is its typical uppercase, eight hexadecimal digit form on a 32-bit build. Other libraries commonly include a `0x` prefix. Neither form is a portable numeric encoding from which one should try to reconstruct a pointer.

Any string read by a `scanf` conversion must leave room for a NUL. A correctly sized example is:

```c
#include <stdio.h>

int main(void)
{
    char name[50];
    if (scanf("%49s", name) != 1)
        return 1;
    printf("name: %s\n", name);
    return 0;
}
```

The `49` is a maximum consumed length. The array has a 50th byte for `'\0'`. Without a width, `%s` does not know the array's size, and overlong input writes beyond it. `gets` was removed in C11 rather than repaired, so do not use it as an example to compile and run. Safe line-oriented input generally uses `fgets` and then removes a carried newline and handles a truncated line. Annex K `gets_s` is not portable, and `scanf_s` does not have the same calling shape on every platform that offers that name.

With MSVC, a width-bounded string read is:

```c
char name[50];
if (scanf_s("%49s", name, 49u) == 1)
    printf("%s\n", name);
```

The extra unsigned size argument is required after `name` on MSVC and in C11 Annex K for `%s`; the count bounds the **array**, whereas the `49` in the format is the maximum number of the input characters stored before adding NUL. Declare `unsigned int cap = (unsigned int)sizeof name;` and pass `cap` instead of `49u` to avoid mismatches if the array's size changes. For a single character target `char ch`, the corresponding `scanf_s("%c", &ch, 1u) == 1` consumes a character. `scanf_s` with these extra arguments is a platform-specific contract; other C libraries may offer a different kind of `scanf_s` or no routine of that name. The ordinary width-bounded examples above use the portable interface. In particular, the MSVC form does not have the same type of the size argument as the C Annex K form.

## Wide strings and their locale

`wchar_t` is a character type whose values do not necessarily occupy one byte; its size depends on the platform and toolchain. A wide literal has `L` before its quotes, not after them. `%ls` prints a wide string, while `scanf("%ls", buf)` needs a `wchar_t` buffer with enough space for all converted characters and the wide NUL terminator. An ordinary narrow `char` array cannot safely receive it. For output in a suitable locale on MSVC, `_setmode(_fileno(stdout), _O_U16TEXT)` is the supported console configuration for wide text; compile with `/utf-8` so source characters and the execution character set agree. This combination makes one Windows example clearer than a generic source snippet relying on a `wchar_t *` cast.

For an ordinary-language explanation, separate the three jobs: the literal's `L` chooses its width, the array or pointer's element type relates it to a `wchar_t`, and the output conversion follows `printf`'s actual argument type. The `l` before `s` is not a left-justification flag, and it is not the same as `L` in `%Lf`. If the console locale cannot represent wide characters, the call can fail even when the format and array types are correct. A wide string containing one non-BMP character is not made of one `wchar_t` on every platform. Do not assume UTF-16 on Linux or UTF-32 on Windows.

## The exercises at a glance

| Command | Input supplied | `printf` output |
| --- | --- | --- |
| `printf("%c", 67)` | `67` is an `int` encoding an ASCII character | `C` |
| `printf("%d", 67)` | The same numeric value | `67` |
| `printf("%o %x %X", 100u, 100u, 100u)` | Three correctly typed decimal unsigned values | `144 64 64` |
| `printf("%+d %+u", 7, 7u)` | One signed and one unsigned integer | `+7 7` |
| `printf("%08d %-6d\\", -12, 12)` | The `\\` in this table displays the single source backslash so it is visible | `-0000012` followed by one space, then `12` followed by four spaces. The zero-padded number therefore occupies nine characters, not eight: it has a sign and eight field positions. |

Separate source characters from their numeric encodings. C guarantees a nonzero code for a NUL character and one for an execution character set with digits contiguous in value. Do not test character codes with a relative shift from `'a'` on every encoding; use `'a'` or the standard `isalpha` tools where appropriate. In these examples, `%c` prints one character; it is not a requirement that the input itself be a one-character string. The same distinctions recur in the original worksheet: identifier spelling, variable value, stored integer type, conversion format, and displayed width are five separate facts.
