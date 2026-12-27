---
title: "Choosing a C stdin Input Function: gets, gets_s, scanf, fgets, getchar, and Buffer Names"
description: "Safe C stdin input: gets, gets_s, scanf widths, fgets truncation, getchar bounds, fflush(stdin), and sz/str buffer naming."
slug: c-stdin-input-functions-and-naming
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-27T16:04:20.000Z"
updatedAt: "2026-12-27T16:04:20.000Z"
sources:
  - title: "Function Notes"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Ze1Fw2d5aigQAvkgcXoc9xX6nvd"
    accessed: "2026-12-28"
corrections: []
---

## Pick the function by what you are reading

Five C standard-library entry points show up in almost every beginner's input code: `gets`, `gets_s`, `scanf`, `fgets`, and `getchar`. They are not interchangeable, and the choice is decided by *what unit of input you want* and *who enforces the bound*. For the stack-smashing mechanics behind an unbounded `gets`, see [C Safe Input and Buffer Overflow](/articles/c-buffer-overflow-and-safe-input/); this article is the API-level decision guide and the correction of the accompanying function notes.

![Choosing a C standard input function](/figures/choosing-a-c-input-function.svg)

| Function | Unit read | Length bound | Keeps `'\n'`? | Portable? | Verdict |
| --- | --- | --- | --- | --- | --- |
| `gets(buf)` | One line | **None** | Strips it | **Removed in C11** | Never use |
| `gets_s(buf, n)` | One line | `n - 1` chars | Strips it | No (C11 Annex K, MSVC) | Only in MSVC-only code |
| `scanf("%Ns", buf)` | One whitespace-delimited token | `N` chars + `'\0'` | Leaves it in `stdin` | Yes | Fine for tokens, awkward for lines |
| `fgets(buf, n, stdin)` | Up to `n - 1` chars or through `'\n'` | `n - 1` chars | **Yes** | Yes | Default choice for lines |
| `getchar()` | One character | Your loop's job | Consumed as a char | Yes | For character-by-character parsing |

## `gets`: unbounded by design

`gets(char *s)` has no size parameter, so it cannot know how many bytes `s` points to. It reads until `'\n'` or EOF and writes past the end of the buffer whenever the line is longer. C11 **removed** the function from the standard (C99 deprecated it); modern MSVC and glibc either omit it or emit an error. There is no call site where it can be made safe by choosing a bigger array.

## `gets_s`: bounded, but optional and aborting

`gets_s(char *s, rsize_t n)` reads at most `n - 1` characters into an `n`-byte buffer, appends `'\0'`, and consumes the newline. If the line is too long — the input reaches the `n - 1` limit before a newline or EOF — it does **not** silently truncate: it calls the Annex K constraint handler, which by default aborts the process. For `gets_s(cName, 8)`, any line of 8 characters or more triggers that handler.

The catch is availability. Annex K is an optional C11 annex; MSVC implements it, glibc does not, so portable code cannot rely on it. It also makes untrusted input a denial-of-service vector (a long line kills the process). Prefer `fgets`, where you decide what to do with an overlong line.

## `scanf`: width is mandatory, and `%s` is not a line reader

`scanf("%10s", szBuf)` stores at most 10 characters plus the terminating `'\0'`, so the destination must be at least **11** bytes: `char szBuf[11];`. Writing `char szBuf[10];` with `"%10s"` is an off-by-one overflow. Always check the return value (number of conversions, or `EOF`) before using the buffer:

```c
char szWord[11];

if (scanf("%10s", szWord) != 1)
{
    /* input failure or EOF: szWord is not usable */
}
```

`%s` stops at the first whitespace character — space, tab, or newline — so it reads a *token*, not a line. That is what the note means by "a line with a space finishes the read"; more precisely, the read stops *at* the space, leaving everything after it in `stdin`, including the trailing `'\n'`. That leftover newline is the classic reason a subsequent `fgets` appears to return an empty string. Mixing `scanf` and `fgets` on the same stream requires draining the remainder of the line first.

Two more details from the scanset examples in the earlier notes are worth keeping in mind: in `%[0-9]` the width goes **before** the conversion (`%7[0-9]`, not `%[0-9]7s`), a comma inside `[...]` is a literal character rather than "or", and scansets do not skip leading whitespace.

## `fgets`: the portable line reader, and why `\10` is not a newline

The note writes `fget(cName,8,stdin);` — the function is **`fgets`**, with an `s`. With `char cName[8];`, the call `fgets(cName, 8, stdin)` reads at most `8 - 1 = 7` characters, then appends `'\0'`. The three cases are:

| Input line | `cName` after `fgets` | Still in `stdin` |
| --- | --- | --- |
| `Ada\n` | `'A','d','a','\n','\0'` | nothing |
| `1234567\n` | `'1'...'7','\0'` (no newline) | `"\n"` |
| `123456789\n` | `'1'...'7','\0'` | `"89\n"` |

The note's claim that an input shorter than 8 "will have `\10`, i.e. newline on Windows" gets the escape sequence wrong. **`'\n'` is 0x0A (decimal 10, octal `\12`), while C's octal escape `\10` is 0x08 — backspace (BS).** They differ because the decimal number 10 is written as octal 12, not octal 10. On every platform, C text mode translates the platform's line ending into `'\n'` (0x0A) for the program; writing `"\10"` into your code would test for a backspace, not a newline.

`fgets` keeps `'\n'` when it fits, which is useful for detecting truncation: a complete line ends with `'\n'` (unless EOF occurred right after the last character), while an overlong line fills the buffer to `n - 1` characters with no newline. Check for truncation **before** stripping the newline, because once it is gone you can no longer tell which case you had:

```c
#include <stdio.h>
#include <string.h>

#define NAME_CAP 8

static void discard_rest_of_line(void)
{
    int ch;
    while ((ch = getchar()) != '\n' && ch != EOF)
        ;
}

/* Returns 0 = complete line, 1 = truncated, -1 = EOF or error. */
static int read_line(char *buf, int cap)
{
    size_t len;

    if (cap < 2 || fgets(buf, cap, stdin) == NULL)
        return -1;

    len = strlen(buf);
    if (len > 0 && buf[len - 1] == '\n')
    {
        buf[len - 1] = '\0';
        return 0;
    }
    if (len == (size_t)(cap - 1))
    {
        discard_rest_of_line();
        return 1;
    }
    return 0;   /* EOF immediately after the last character */
}

int main(void)
{
    char szName[NAME_CAP];

    printf("Enter name (max %d characters): ", NAME_CAP - 1);
    if (read_line(szName, (int)sizeof(szName)) == 1)
        printf("Name was truncated to %d characters.\n", NAME_CAP - 1);
    printf("Name: %s\n", szName);
    return 0;
}
```

`sizeof` is valid on a real array (`sizeof(szName) == 8`), not on a `char *` parameter, where it yields the pointer size. `fgets` takes an `int` count, so clamp `cap` if it can ever exceed `INT_MAX`.

## `getchar`: bounded loops, `EOF`, and the off-by-one

The note's loop reads characters into `cName` with `iNameIndex < 8` and then calls `fflush(stdin);`:

```c
iNameIndex = 0;
while ((chInput = getchar()) != '\n' && iNameIndex < 8)
{
    cName[iNameIndex++] = chInput;
}
fflush(stdin);
```

As written, this has four defects:

1. **Off-by-one overflow.** If `cName` is `char cName[8]`, valid indices are `0..7`. Allowing `iNameIndex < 8` writes `cName[8]` on the eighth character. The bound must be `iNameIndex < 7`, i.e. `< (int)sizeof(cName) - 1`, leaving one byte for the terminator.
2. **Missing NUL terminator.** The loop never writes `cName[iNameIndex] = '\0';`, so `cName` is a character array, not a C string. Passing it to `printf("%s")` or `strlen` reads out of bounds.
3. **`char` cannot reliably hold `EOF`.** `getchar()` returns `int` so it can represent every `unsigned char` value plus `EOF` (typically `-1`). Storing it in `char chInput` loses that distinction when `char` is unsigned (the default on ARM), turning EOF into an infinite loop. Declare `int ch;`.
4. **`fflush(stdin)` is undefined behavior** in standard C, and it does not fix a loop that stopped early. If the input was longer than 7 characters, the loop exits with `iNameIndex == 7` and the remaining characters — including the newline — are still waiting in `stdin`. The second loop in the note then consumes those leftovers as if they were a fresh serial number. MSVC's extension discards unread buffered input; other libraries may do nothing at all. `rewind(stdin)` is not a substitute either: it repositions a seekable stream and usually fails on a terminal or pipe, and it does not mean "clear the keyboard buffer".

The clean fix is to **drain the entire line in the loop**, while storing only the first `cap - 1` characters:

```c
#include <stdio.h>

#define NAME_CAP 8

int main(void)
{
    char szName[NAME_CAP];
    int ch;
    int i = 0;
    int truncated = 0;

    printf("Enter name (max %d characters): ", NAME_CAP - 1);
    while ((ch = getchar()) != '\n' && ch != EOF)
    {
        if (i < NAME_CAP - 1)
            szName[i++] = (char)ch;
        else
            truncated = 1;   /* still consume the rest of the line */
    }
    szName[i] = '\0';

    if (truncated)
        printf("Name truncated to %d characters.\n", NAME_CAP - 1);
    printf("Name: %s\n", szName);
    return 0;
}
```

No `fflush(stdin)`, no leftover characters for the next prompt, and `szName` is always NUL-terminated. For whole lines, `fgets` plus `discard_rest_of_line` from the previous section achieves the same thing with less code.

## Naming buffers: what `sz` and `str` promise

The last line of the note records a naming convention: prefix a zero-terminated character array with `sz`, and use `str` for a string value. This is Hungarian notation (a Microsoft-style local convention, not part of the C language), and it is useful only if the prefix is honest:

| Prefix | Meaning | Example |
| --- | --- | --- |
| `sz` | zero-terminated C string (`char` array or `char *`) | `char szName[32];` |
| `str` | string object / string variable | `std::string strName;` (C++) |
| `c` / `ch` | a single character | `char cInitial;`, `int ch;` |
| `n` / `i` | integer count / loop index | `int nLen;`, `size_t iIndex;` |
| `g_` | file-scope global | `int g_nCount;` |
| `s_` | `static` storage | `static int s_nNextId;` (see [C Scope, Lifetime, and static](/articles/c-scope-lifetime-and-static/)) |

The important contract is that `sz` means **NUL-terminated**. Calling an array `szName` when it was filled by a loop that forgot `szName[i] = '\0'` is worse than having no prefix at all: it tells the next reader that `strlen` and `%s` are safe when they are not. Use `char cName[8]` (or `cBuf[8]`) for a raw character buffer whose termination is not yet guaranteed, and rename it to `szName` only once the terminator is written. Even better, make the type carry the invariant — `size_t` for sizes, `std::string` in C++ — and reserve prefixes for disambiguating scope and role rather than replacing type information.

## Checklist

- Reading a line? Use `fgets` with a real array's `sizeof`, check for truncation before removing `'\n'`, and drain any leftover characters.
- Reading formatted tokens? Use `scanf` with an explicit width one byte smaller than the buffer, and check the return value.
- Reading one character? Use `int ch = getchar();` and test for `EOF`.
- Never `gets`; avoid `gets_s` unless the target is deliberately MSVC-only.
- Never `fflush(stdin)` or argument-less `rewind()`; discard unread input with a `getchar` loop.
- Reserve `sz` for buffers you have actually terminated with `'\0'`.
