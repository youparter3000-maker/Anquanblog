---
title: "Macro Idioms in MSVC C: Statement Macros, Compatibility Hacks, and Three Worked Programs"
description: "Named constants, multi-statement macros, TCHAR and legacy keyword hacks, annotation macros, and corrected coordinate-drawing and random-selection exercises."
slug: c-macro-idioms-and-worked-exercises
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-30T17:10:00.000Z"
updatedAt: "2026-12-30T17:10:00.000Z"
sources:
  - title: "预编译指令"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/XvzDwi4dgiM7FPkfNfJcir3XnYd"
    accessed: "2026-12-30"
corrections: []
---

The basic directive syntax, argument parenthesization, `#` / `##`, include guards, and conditional compilation are covered in the earlier preprocessor article. What the source notes add is the working vocabulary of MSVC macro idioms — including several hacks that break in modern C — plus three programs that use coordinate geometry and input-driven loops.

## Named constants: macros as symbolic values

```c
#define PI 3.14f              /* symbolic constant */
#define ERROR_DIV_ZERO -1
#define ERROR_FILE_NOOPEN -2
#define ERROR_POINT_NULL -3
```

Windows SDK headers use the same idiom on a much larger scale. `winnt.h` defines debug status codes as named hexadecimal constants, for example `#define STATUS_ACCESS_VIOLATION ((DWORD)0xC0000005L)` — the value a debugger reports when an access violation occurs. The macro gives that number a searchable name. It is still a token substitution with no type and no address; use `const` or `enum` when you want type checking.

`3.14f` is a `float` approximation of π. For geometry that needs precision use a `double` constant such as `3.141592653589793`, or `M_PI` where available.

## Multi-statement macros need `do { } while (0)`

The note's `PRINT` macro expands to two statements:

```c
#define PRINT(x) printf("%s",x);printf("\r\n")

int i = 0;
for (i = 0; i < 5; i++)
{
    PRINT("Hello");   /* appears safe only because of the braces */
}
```

Inside an unbraced `if` or `else`, that expansion is broken:

```c
if (done)
    PRINT("Hello");
else
    puts("Working");
/* expands to: */
if (done)
    printf("%s","Hello"); printf("\r\n");
else                       /* syntax error: else has no matching if */
    puts("Working");
```

Only the first `printf` belongs to the `if`; the second ends the statement, so the `else` is orphaned. Wrap the body in `do { ... } while (0)` and parenthesize every parameter use:

```c
#define PRINT(x) do { printf("%s", (x)); putchar('\n'); } while (0)
```

The trailing `while (0)` makes the whole expansion a single statement that requires a semicolon at the call site, and `do { } while (0)` — unlike a bare `{ }` block — also works with `if (...) ...; else ...` because it consumes that semicolon. Note the newline fix too: on Windows text-mode streams `printf("\r\n")` outputs `\r\r\n` because `\n` is already translated to CRLF. Use `\n`.

## Compatibility macros, and two VC6.0 hacks that do not do what the note claims

`<tchar.h>` maps `TCHAR` to `char` or `wchar_t` depending on `_UNICODE` / `_MBCS`, letting one source file build in ANSI or Unicode mode; the character-encoding article has the full mapping table. Two other snippets in the note need correction.

First, two `#define INT` lines in the same file:

```c
#define INT int;
#define INT __int64;
```

Neither line is usable as written. The trailing semicolons become part of the replacement list (`INT x;` expands to `int; x;`), and macro redefinition is a constraint violation unless the second definition is textually identical (C11 6.10.3p2); MSVC emits `C4005: 'INT': macro redefinition`. Select one width per configuration instead:

```c
#ifdef USE_64BIT_INT
#define INT __int64
#else
#define INT int
#endif
```

Second, the `for` hack:

```c
#define for if(1)for
// #define for if(0)else for
```

The note claims this makes `for (int i = 0; i < 10; i++)` give the loop variable block scope in VC6.0. That is wrong. VC6.0 is a C89 compiler and does not support a declaration in a `for` initializer at all; the screenshot in the source shows exactly that failure (`C2143: syntax error: missing ';' before 'type'`), made harder to read because `for` was redefined. C99 introduced the `for`-statement scope for `i`; compile as C99 or later and no macro is needed. The `if(1)for` / `if(0)else for` pair is an old workaround for *other* macro-expansion and `else`-pairing issues in pre-C99 MSVC, not a way to add C99 scope. Redefining a keyword such as `#define while if` is worse: every `while` turns into an `if`, silently changing control flow and making the source unreadable.

The `If` / `Then` / `Else` / `Endif` syntax macros (`#define If if(`, `#define Then ){`, ...) are a similar dead end: they hide real control-flow keywords behind token fragments, break syntax highlighting and debugging, and produce errors that point at macro expansions rather than source lines.

## Annotation macros and 16-bit leftovers

Empty macros carry information for humans or for static analysis tools without emitting code:

```c
#define IN
#define OUT
#define far
#define near
#define cdecl
#define afx_msg     /* MFC message handler annotation */
```

`IN` and `OUT` document parameter direction in Windows API headers; `afx_msg` marks MFC message handlers. `far`, `near`, `cdecl`, `pascal`, and the `lp` prefix ("long pointer") are 16-bit Windows relics from the segmented-memory era. On 32-bit and 64-bit Windows they have no effect, and old headers often define them as empty macros. The note's `#undef far`, `#undef near`, and `#undef pascal` remove them when a name collides; prefer not to define them at all in new code.

Locale is a separate portability concern raised at the end of that section: time zones, currency units, date formatting, and fonts are region-dependent, so a program built and tested on an English Windows installation can behave differently on a Chinese one. Use locale-aware APIs (`setlocale`, Windows `LOCALE_*` / `GetLocaleInfoEx`) rather than hardcoding formatting.

## Exercise 1: a diamond outline from four lines

The first program draws a 7×7 diamond by testing four line equations in a nested loop:

```c
if ((niIndex + 3 == njIndex) || (-niIndex + 3 == njIndex) ||
    (niIndex - 3 == njIndex) || (-niIndex + 9 == njIndex))
{
    printf("*");
}
else
{
    printf(" ");
}
printf("\r\n");
```

The four equations are `y = x + 3`, `y = -x + 3`, `y = x - 3`, and `y = -x + 9`, which form the four edges of a diamond centered at `(3, 3)` — the coordinate derivation in the comment is consistent with the code. Row 0 prints one `*`, rows 1–2 two, row 3 two, rows 4–5 two, row 6 one. The one defect is `printf("\r\n")`: on Windows in text mode this emits `\r\r\n`. Use `printf("\n")` and let the C runtime perform the newline translation.

## Exercise 2: random roll-call without UB or real names

The second program keeps a list of 32 names, picks one at random on each `'1'` keypress, and swaps the chosen entry to the end of the active range so no name is drawn twice. The algorithm is sound; the implementation has four defects.

1. `fflush(stdin)` is **undefined behavior** in standard C (and MSVC's support for it is an extension). Discard the rest of the line with a `getchar()` loop until `'\n'` or `EOF`.
2. `char chInput` cannot hold `EOF` reliably; `getchar()` returns `int`, so store it in `int` and exit the loop on `EOF` instead of spinning forever.
3. `strcpy(TempName, szNames[nRandIndex])` writes into a fixed `char[20]`; any name of 20 bytes or more overflows it. Swapping array indices avoids copying strings altogether.
4. `rand() % n` has modulo bias when `RAND_MAX + 1` is not a multiple of `n`, and `srand(time(0))` reseeds identically within the same second.

The source's roster contained real personal names; they are replaced here with anonymous placeholders:

```c
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define NAME_LEN 20
#define CLASS_SIZE 32

static const char *names[CLASS_SIZE] = {
    "Student01", "Student02", "Student03", "Student04",
    "Student05", "Student06", "Student07", "Student08",
    "Student09", "Student10", "Student11", "Student12",
    "Student13", "Student14", "Student15", "Student16",
    "Student17", "Student18", "Student19", "Student20",
    "Student21", "Student22", "Student23", "Student24",
    "Student25", "Student26", "Student27", "Student28",
    "Student29", "Student30", "Student31", "Student32"
};

static void discard_line(void)
{
    int ch;
    while ((ch = getchar()) != '\n' && ch != EOF) { }
}

int main(void)
{
    int pool[CLASS_SIZE];
    int remaining = CLASS_SIZE;
    int i;

    for (i = 0; i < CLASS_SIZE; ++i)
    {
        pool[i] = i;
    }
    srand((unsigned)time(NULL));

    for (;;)
    {
        int ch = getchar();
        if (ch == EOF || ch == 'q')
        {
            break;
        }
        discard_line();
        if (ch != '1' || remaining == 0)
        {
            continue;
        }

        i = rand() % remaining;              /* or use rejection sampling */
        printf("Selected: %s\n", names[pool[i]]);
        pool[i] = pool[--remaining];         /* swap picked slot out of range */
    }
    return 0;
}
```

For an unbiased draw, reject values of `rand()` above `limit - (RAND_MAX + 1) % limit` before taking the remainder.

## Exercise 3: why the "five-pointed star" program is not a star

The third program loops over a 17×17 grid and combines three conditions: two pairs of diagonal lines (`-4*njIndex + 32 == niIndex`, `4*njIndex - 32 == niIndex`, `njIndex + 4 == niIndex`, `-njIndex + 20 == niIndex`) and a horizontal line at `niIndex == 4`. Those equations produce crossing lines, not the five segments of a pentagram. Three more bugs make the output unpredictable:

- `nCount`, `cruentCount`, and `count` are never reset inside the row loop. `cruentCount` stays `0` and `nCount` grows monotonically, so `if (cruentCount < nCount)` becomes true permanently after the first hit and fills the entire two diagonal lines with `*`.
- `if (njIndex % 1 == 0 && njIndex > 0)` is true for every positive integer — `% 1` is always `0`.
- `count` is incremented but never read.

A reliable way to draw a pentagram is to compute five vertices on a circle at 72° intervals, connect vertex `i` to vertex `(i + 2) % 5`, and mark grid cells close to each of the five segments:

```c
#include <math.h>
#include <stdio.h>

#define SIZE 25
#define CX 12.0
#define CY 12.0
#define RADIUS 11.0

static int on_segment(double px, double py,
                      double ax, double ay, double bx, double by)
{
    double dx = bx - ax;
    double dy = by - ay;
    double t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
    double qx, qy;

    if (t < 0.0 || t > 1.0)
    {
        return 0;
    }
    qx = ax + t * dx;
    qy = ay + t * dy;
    return hypot(px - qx, py - qy) <= 0.55;
}

int main(void)
{
    const double pi = 3.141592653589793;
    double vx[5], vy[5];
    int i, row, col;

    for (i = 0; i < 5; ++i)
    {
        double a = -pi / 2.0 + i * 2.0 * pi / 5.0;
        vx[i] = CX + RADIUS * cos(a);
        vy[i] = CY + RADIUS * sin(a);
    }
    for (row = 0; row < SIZE; ++row)
    {
        for (col = 0; col < SIZE; ++col)
        {
            int hit = 0;
            for (i = 0; i < 5; ++i)
            {
                int j = (i + 2) % 5;
                if (on_segment(col, row, vx[i], vy[i], vx[j], vy[j]))
                {
                    hit = 1;
                    break;
                }
            }
            putchar(hit ? '*' : ' ');
        }
        putchar('\n');
    }
    return 0;
}
```

Build with `-lm` on Unix-like systems for `cos`, `sin`, and `hypot`; MSVC's CRT provides them without an extra library.
