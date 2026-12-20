---
title: "C Preprocessor: Macros, Includes, and Conditional Compilation"
description: "How the preprocessing phase handles object-like and function-like macros, header inclusion, conditional compilation, and the worksheet's 18 macro exercises."
slug: c-preprocessor-macros-includes-and-conditionals
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:29:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Scope and Preprocessor Directives"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/BPjewlcMiiRmUhkIsYgciKd7npb"
    accessed: "2026-12-17"
corrections: []
---

The preprocessor runs before the compiler proper. It handles directives — lines beginning with `#` — and produces the translation unit the compiler sees. The notes describe the directives correctly at the level of names, but several examples fail to compile and several claims are too broad. The attached worksheet asks for eighteen macros; this article keeps the useful ones and fixes the ones that break.

The scope and lifetime half of the same note is in the companion article on C scope, linkage, and object lifetime.

## Directives are not statements

A directive starts with `#` at the beginning of a line, ends at the newline, and takes no semicolon. A multi-line directive needs a backslash as the last character before each newline; trailing spaces after the backslash break the continuation.

The notes themselves show the trap:

```c
#define MAX_SIZE 100;
int a[MAX_SIZE] = {0};
```

The semicolon is part of the replacement list, not a separator. The expansion is `int a[100;]`, which MSVC 14.39 rejects with `C2143: syntax error: missing ']' before ';'`. Write `#define MAX_SIZE 100`.

One claim in the notes is too strong: preprocessing is not unique to C. C++ uses the same model, and other languages have preprocessors. What is distinctive is that the C standard defines the directive set as part of the language, rather than leaving it to a separate tool.

## Object-like macros

`#define SIDE 5` replaces every later occurrence of the token `SIDE` in the same translation unit. Macro names inside string literals and character constants are not replaced; `"SIDE"` stays `"SIDE"`. A definition at file scope lasts to the end of the file unless `#undef` ends it earlier.

Precedence is the usual problem. The notes' pair

```c
#define SIDE 5
#define AREA SIDE*SIDE
```

expands `100 / AREA` to `100 / 5 * 5`, which is 100, not 4. Parenthesise the whole replacement list:

```c
#define AREA (SIDE * SIDE)
```

Many standard headers define this kind of macro as a named constant, but the macro is still a token substitution. It has no type and no address. For a typed constant use `const int side = 5;` in C, or `enum { side = 5 };` when a compile-time constant expression is required.

## Function-like macros

A function-like macro requires no space between the macro name and the opening parenthesis:

```c
#define MIX(a,b) ((a)*(b)+(b))
#define ISLEAPYEAR(x) (((x) % 4 == 0 && (x) % 100 != 0) || ((x) % 400 == 0))
```

Write `#define MIX (a,b) ...` and `MIX` becomes an object-like macro whose replacement list starts with `(a,b)`. Parenthesise every parameter and then the whole expression, exactly as the notes ask. `MIX(1+2, 3+4)` would otherwise expand with the wrong grouping.

### Macro arguments are evaluated as tokens, not passed by value

The notes say the formal parameters "do not allocate storage and need no type". The first half is right: an argument is a sequence of tokens substituted into the replacement list. The consequence they omit is that an argument can be evaluated more than once, or not at all.

```c
#define NUMSQUARE(x) ((x)*(x))
#define TWONUMMIN(x,y) ((x)>(y)?(y):(x))
```

`NUMSQUARE(i++)` expands to `((i++)*(i++))`, modifying `i` twice in one expression: undefined behaviour. `TWONUMMIN(i++, 2)` expands so that `i++` appears twice; MSVC produced `2` and left `i` at 3 for one input, but you cannot rely on the order. A real function evaluates each argument once before the call. Use one when the argument has side effects.

Conditional operator macros also have a hidden cost: the selected branch is evaluated once, but an argument that appears in both sides can still be evaluated twice. For a numeric minimum use a helper function, not a macro with side-effecting arguments.

### Stringification and token pasting

`#` before a parameter turns the argument tokens into a string literal; `##` concatenates tokens. Both are only meaningful in a function-like macro's replacement list.

```c
#define STR(x) #x
#define STR2(x) STR(x)
#define CAT(a,b) a##b
```

`STR(SIDE)` produces `"SIDE"`; it does not expand `SIDE` first. The two-level `STR2(SIDE)` produces `"5"`. That extra indirection is a standard trick worth knowing. `int CAT(my,Var) = 7;` declares `myVar`, which the compiler accepted in a test build.

## Undefining macros and predefined names

`#undef MAX_SIZE` removes the definition. Later occurrences are left alone, which is often what you want around a header that defines a short name you need to reuse.

The notes list five predefined macros and describe `__STDC__` as a test for "ANSI C". Two corrections matter:

- `__DATE__` and `__TIME__` expand to string literals. The notes print them with `printf("%d", __DATE__)`, which MSVC flags with C4477 and C4313 because a `char *` is passed where `%d` expects an `int`. Use `%s`. `__LINE__` is the only one of the five that is an integer.
- `__STDC__` is not defined by MSVC 14.39 in `/std:c17` mode. The notes' commented-out `printf` would not compile if uncommented. Guard it with `#ifdef __STDC__` and treat its absence as compiler-specific, not as proof of non-conformance.

The C standard also defines `__STDC_VERSION__`, `__STDC_HOSTED__`, and other names in newer revisions, and compilers add their own. `__func__` exists in C99 but is a predefined identifier, not a macro.

## File inclusion

`#include <stdio.h>` searches the implementation's header directories; `#include "my.h"` searches the including file's directory first. One directive names one header. Nesting is allowed.

A header should contain declarations, macro definitions, `typedef` names, and type declarations — not object definitions. The rule from the scope article still applies: put `extern int g_count;` in the header and `int g_count = 0;` in one `.c` file.

The notes say that if `age.c` includes `age.h`, the two become one file, so a "global static variable" in `age.h` is valid in `age.c` without `extern`. True, but read the consequence carefully: `static int counter;` in a header creates **one private copy in every translation unit that includes it**. That is not a shared global. For a shared object declare it `extern` in the header.

Protect every header against double inclusion:

```c
#ifndef GLOBALS_H
#define GLOBALS_H
/* declarations */
#endif
```

`#pragma once` is shorter and widely supported, including by MSVC, but it is not part of the C standard. The include guard always works.

## Conditional compilation

`#if` takes an integer constant expression. Identifiers that are not macros evaluate to `0`, so `#if UNDEFINED_MACRO` takes the `#else` branch; a test build confirmed this. Use `#ifdef NAME` for "defined" and `#if defined(NAME)` when the test is part of a larger expression. `#ifndef`, `#elif`, `#else`, and `#endif` complete the set.

```c
#if defined(_WIN32)
    /* Windows-only code */
#elif defined(__linux__)
    /* Linux-only code */
#else
#error "Unsupported platform"
#endif
```

`#if` cannot evaluate a `const int` variable at compile time. It can evaluate macros and integer literals only.

`#line 100 "nihao"` resets the reported line number and file name for subsequent diagnostics. It changes the compiler's view of the source location, not the source code. `#error message` stops the build with your text; it is the right tool for an unsupported configuration. `#pragma` is implementation-defined: MSVC understands `#pragma once`, `#pragma message("...")`, and `#pragma code_seg(...)`, while another compiler may ignore them or warn. Unknown pragmas are not portable errors, but they are not portable behaviour either.

## The eighteen worksheet macros

The attachment is a list of `#define` lines followed by a `main` that prints them. The arithmetic macros are mostly correct; the problems are types, precedence, side effects, and a stray semicolon.

### Seconds, sums, and squares

`#define SECOND 365*24*60*60` expands to a 32-bit `int` expression with value 31536000. The demo prints it with `%lld`, which expects a `long long`; MSVC warns C4477. The value happened to print correctly on this ABI, but the call is undefined. Write `#define SECOND 31536000LL` and keep `%lld`, or keep the expression and use `%d`.

`TWONUMADD`, `TWONUMSUB`, `TWONUMMUL`, `TWONUMMIN`, and `TWONUMMAX` all parenthesise correctly. `NUMSQUARE(x)` is parenthesised but evaluates `x` twice; do not pass `i++`.

### Calendar and parity

`ISLEAPYEAR` has the right rule: divisible by 4 and not by 100, unless divisible by 400. The year argument appears up to three times, so a side-effecting argument is unsafe. `DAYSINMONTH(year, month)` uses a backslash continuation correctly and returns 29 or 28 for February, 30 for April, June, September and November, and 31 otherwise. It also repeats `year` and `month`; a function is safer if the inputs are expressions.

`ISEVEN(x)` and `ISODD(x)` use `% 2`, which works for negative integers as well (`-3 % 2` is `-1`, so `ISODD(-3)` is true). Fine as written.

### Prime, gcd, and lcm

`#define ISPRIMER(x) IsPrime(x)` only wraps a call, and the helper is wrong: it returns 1 for `0` and for every negative number. A test run printed `IsPrime(-7)=1` and `IsPrime(0)=1`. Start with `if (x < 2) return 0;`, then test divisors with `d <= x / d` so that a large prime does not overflow `d * d`.

The `gcd` helper returns a negative result for negative inputs: `gcd(-10, 18)` printed `-2`. Return the absolute value if the macro is meant to be a mathematical gcd.

`#define LCM(x,y) (x / GCD(x, y)) * y;` ends with a semicolon. In `int nMin = LCM(10, 18);` the extra `;` is a harmless empty statement, but in `if (LCM(10, 18) > 0)` the expansion is `if ((10 / gcd(10,18)) * 18; > 0)` and MSVC reports three syntax errors. Remove the semicolon. The macro also overflows `int` easily: `LCM(50000, 50001)` printed `-1794917296` in a test build. Compute in `long long` and check the range.

### Characters, digit count, volume, average

`ISALPHA` and `ISDIGIT` are hand-written ASCII ranges. They work for the `'a'` and `'v'` in the demo but not for arbitrary bytes on a signed-`char` implementation. Use `isalpha((unsigned char)c)` and `isdigit((unsigned char)c)` from `<ctype.h>` outside a macro.

`#define COUNT_DIGITS(x) strlen(x)` does not count digits in an integer. The demo converts the integer to a string with `sprintf` first, then measures the string; all the macro does is call `strlen`. If the task is "how many digits", write a function that divides by 10, or use `snprintf` and check its return value. Also note that `strlen` returns `size_t`, so storing it in `int` and printing with `%d` narrows the result.

`#define CYLINDERVOL(r,h) (PI*(r)*(r)*(h))` parenthesises correctly. `PI` is `3.14f`, a `float` approximation; use `3.141592653589793` as a `double` if precision matters, and note that `r` is evaluated twice.

`#define AVGTHREENUM(x,y,z) (((x)+(y)+(z))/3.0f)` has correct precedence but adds three `int` values before converting. Three values of 2000000000 overflow; a test printed `568344256.000000` instead of 2000000000. Cast before adding:

```c
#define AVGTHREENUM(x,y,z) (((double)(x) + (y) + (z)) / 3.0)
```

## Before you use a macro

- No trailing semicolon in a `#define`; use `\` as the last character of a continued line.
- Parenthesise every argument and the whole replacement list.
- Never pass `i++` or a function call with side effects to a macro that uses an argument twice.
- Prefer a typed `const`, `enum`, or inline function when a macro is only imitating one.
- Declare shared globals in headers with `extern`; never define them in a header.
- Use include guards or `#pragma once`, and `#ifdef __STDC__` before printing a predefined macro that may not exist.
