---
title: "C Characters and Strings: Encoding, Portability, and Safe Handling"
description: "Unaligned reads, MSVC's rand LCG, NUL-terminated vs length-prefixed strings, ASCII, Unicode, TCHAR, removed gets, strcmp, and two corrected string exercises."
slug: c-characters-strings-and-encoding
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-23T16:16:38.000Z"
updatedAt: "2026-12-23T16:22:32.000Z"
sources:
  - title: "Characters and Strings"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/JPoowgEgzip2RYkiFH7cGojjnMb"
    accessed: "2026-12-24"
corrections: []
---

## Reading a multi-byte integer from an unaligned address

An `int` object has an alignment requirement (typically 4 bytes). Reading it through an `int *` whose address is not a multiple of that alignment is undefined behavior in C, even on x86 where the hardware tolerates it. It is also a strict-aliasing violation if the bytes were not stored as an `int`.

The notes describe two cases:

- If the address is 4-byte aligned (ending in `0`, `4`, `8`, `C` in hex), a 32-bit `int` can be read directly.
- If it is not aligned, you must fetch the individual bytes and assemble the value with shifts and bitwise OR.

The second case is right in spirit, but do not implement it by casting to `int *`. Use `memcpy`, which the compiler lowers to a single load on x86 and to safe byte assembly elsewhere:

```c
#include <stdint.h>
#include <string.h>

uint32_t read_u32_le(const unsigned char *p)
{
    uint32_t v;
    memcpy(&v, p, sizeof v);   /* defined for any alignment */
    return v;
}
```

If you assemble bytes by hand, the byte order matters. The snippet above assumes a little-endian host (`p[0]` is the least significant byte). For a defined byte order independent of the host, shift explicitly:

```c
uint32_t read_u32_le_explicit(const unsigned char *p)
{
    return (uint32_t)p[0]
         | ((uint32_t)p[1] << 8)
         | ((uint32_t)p[2] << 16)
         | ((uint32_t)p[3] << 24);
}
```

## Inside MSVC's `rand()`: a 32-bit LCG

The C standard requires `rand()` to return a value in `0..RAND_MAX`, but leaves the algorithm to the implementation. MSVC's CRT uses a linear congruential generator (LCG):

```c
int __cdecl rand(void)
{
#ifdef _MT
    _ptiddata ptd = _getptd();
    return (((ptd->_holdrand = ptd->_holdrand * 214013L
            + 2531011L) >> 16) & 0x7fff);
#else  /* _MT */
    return (((holdrand = holdrand * 214013L + 2531011L) >> 16) & 0x7fff);
#endif  /* _MT */
}
```

Read it piece by piece:

- `state = state * 214013 + 2531011` advances a 32-bit LCG. The `L` suffix is a 32-bit `long` on MSVC (LLP64), so the multiplication wraps modulo 2^32.
- `>> 16` discards the low 16 bits, which in an LCG have the shortest, most visible patterns. Taking the high bits gives a better-looking sequence.
- `& 0x7fff` masks to 15 bits, giving `0..32767` (`RAND_MAX = 0x7fff`). The note calls this "clearing the sign bit"; more precisely it keeps the low 15 bits of the shifted value so the result is always non-negative and fits in the standard range.
- Under `_MT` (multithreaded CRT), `_holdrand` lives in thread-local storage via `_getptd()`, so threads do not share one state; `srand()` seeds that thread's state.

With `seed = 0`, the first five values are 38, 7719, 21238, 2437, 8855. This is deterministic and trivially predictable from a few outputs, so `rand()` is unsuitable for security, keys, tokens, or shuffling anything that matters. Use `<random>` (`std::mt19937` with a proper seed) or an OS CSPRING (`BCryptGenRandom` on Windows, `getrandom` on Linux).

## stdio functions may expand as macros

C permits certain library functions to be implemented as function-like macros (C11 7.1.4). MSVC defines `putchar`, `getchar`, and relatives as macros that expand to `putc(c, stdout)` / `getc(stdin)` and, in multithreaded builds, to locking wrappers.

Two consequences:

- **Parenthesize arguments and wrap multi-statement bodies.** A macro that expands to several statements must be wrapped in `do { ... } while (0)` so it works inside an unbraced `if`; every parameter use must be parenthesized so an argument like `a + b` is not reparsed. Passing an argument with side effects is risky because a macro may evaluate it more than once.
- **You can force the real function.** `(putchar)(c)` suppresses macro expansion, and `#undef putchar` removes the macro entirely. This matters when taking the function's address or linking against a specific runtime.

## Two string layouts: NUL-terminated vs length-prefixed

The notes compare two ways to represent a string.

**C style** stores characters followed by a terminating `'\0'`: `H e l l o \0`. Its length is not stored, so `strlen` must scan until the NUL — O(n). You can start processing a stream before knowing its total length, which suits streaming and simple inter-process protocols.

**Pascal style** stores a length prefix followed by the characters, with no required NUL: `05 H e l l o`. The length is O(1), and the string may contain embedded NUL bytes, but the prefix caps maximum length (1 byte → 255) and the consumer needs the header before it can interpret the body.

The note claims "Microsoft C is compatible with both at the low level: `5Hello\0`." That conflates distinct things. A standard C `char *` is **only** NUL-terminated; MSVC does not prepend a length to `char *`. The length-prefixed-plus-NUL layout describes Microsoft's separate string types: `BSTR` (a COM type with a 4-byte character count before the data and a trailing NUL) and MFC/ATL `CString`. Those are library types built on top of C, not a different `char *` representation.

## Encoding: ASCII, code pages, and Unicode

Several claims in the notes need correction before they are safe to rely on.

**`long int` is not 8 bytes by standard fiat.** C requires `sizeof(short) <= sizeof(int) <= sizeof(long) <= sizeof(long long)` and `long >= 32` bits; it does not fix `long` at 8 bytes. On LLP64 (Windows, including Win64, MSVC), `long` is 4 bytes and `long long` is 8. On LP64 (Linux and macOS 64-bit), `long` is 8 bytes. `__int64` is an MSVC extension, not standard C; the portable 64-bit types are `long long` (C99) and `int64_t` / `uint64_t` from `<stdint.h>`.

**ASCII is 7-bit, not "high bit 0 means single byte, high bit 1 means multibyte."** ASCII defines 0x00–0x7F. The high-bit test belongs to specific *multibyte encodings*: in UTF-8, a lead byte with the high bit clear is a 1-byte ASCII character, while sequences with the high bit set encode higher code points; GBK and Shift-JIS use their own lead-byte rules. The old 8-bit "extended ASCII" is not one standard but a family of incompatible code pages (ISO-8859-x, Windows-1252, GBK, and so on), so a byte above 0x7F is meaningless without knowing the code page.

**Unicode is not "two bytes."** Unicode is a character set of code points U+0000–U+10FFFF. Its encodings differ:

- UTF-8: 1–4 bytes per code point, ASCII-compatible.
- UTF-16: one 16-bit code unit for the BMP, a surrogate pair (two code units) for code points above U+FFFF.
- UTF-32: 4 bytes per code point.

`wchar_t` size is implementation-defined: 2 bytes on Windows (UTF-16 code units), 4 bytes on Linux/macOS (UTF-32). So "`wchar_t` = Unicode = 2 bytes" is a Windows assumption. A `L"..."` literal has type `wchar_t[N]`, whose width follows the same platform rule.

To print wide characters, call `setlocale` first and use `wprintf` with `%ls`:

```c
#include <locale.h>
#include <stdio.h>
#include <wchar.h>

int main(void)
{
    setlocale(LC_ALL, "");          /* adopt the user's locale */
    const wchar_t *s = L"Hello";    /* NOT: wchar_t s = L"Hello"; */
    wprintf(L"%ls\n", s);
    return 0;
}
```

Two corrections to the source snippet: `wchar_t s = L"dsd";` is a type error — a string literal cannot initialize a single `wchar_t`; use `const wchar_t *s` or `wchar_t s[]`. And "wpr" is `wprintf`, which expects a wide format string `L"..."`. Do not mix `printf`/`puts` and `wprintf` on the same stream: each stream has one orientation (byte or wide), fixed by the first operation, and mixing them is undefined behavior. On Windows, printing non-ASCII wide characters to a console also requires configuring the console code page (`SetConsoleOutputCP`) or writing UTF-16 directly with `WriteConsoleW`; `setlocale` alone does not make the console render them.

**Newlines are `\n`, and `\r\n` is a text-mode translation.** `\r` is carriage return (0x0D, move column to start of line) and `\n` is line feed (0x0A, advance one line); the pair comes from teletype and telegraph machines. In C text mode, Windows automatically translates `\n` on output into `\r\n` and back on input, while Unix-like systems use `\n` only. So writing `"\r\n"` to a Windows text stream produces `\r\r\n`. The portable rule is to write `"\n"` and let the runtime handle the ending; switch the stream to binary mode (`"wb"` / `"rb"`) only when you need exact bytes.

## `TCHAR` and generic-text mappings

The source note's spreadsheet is Microsoft's `<tchar.h>` **generic-text mapping** table: a set of macros that select a byte, multibyte, or wide-character type and function at compile time, depending on which of `_UNICODE` and `_MBCS` are defined.

| `TCHAR.H` routine | `_UNICODE` & `_MBCS` not defined (SBCS / ASCII) | `_MBCS` defined (ASCII + extension code pages) | `_UNICODE` defined (Unicode) |
| --- | --- | --- | --- |
| `TCHAR` type | `char` | `char` | `wchar_t` |
| `_tprintf` | `printf` | `printf` | `wprintf` |

The first column header in the note ("Unicode and ASCII undefined / ASCII, ASC extension codes / Unicode defined") describes what `TCHAR` resolves to in each build: a single `char` for plain ASCII, a `char` interpreted through the current multibyte code page under `_MBCS`, and a `wchar_t` (UTF-16 on Windows) under `_UNICODE`. `_tprintf` follows the same choice, expanding to `printf` in the first two builds and `wprintf` in the `_UNICODE` build. The same pattern covers the whole `_tcs*` family (`_tcslen` → `strlen` / `_mbstrlen` / `wcslen`, `_tcscpy` → `strcpy` / `_mbscpy` / `wcscpy`) and the `_T()` / `_TEXT()` macros that prefix a literal with `L` only in a Unicode build:

```c
#include <tchar.h>
#include <locale.h>

int main(void)
{
    setlocale(LC_ALL, "");
    TCHAR msg[] = _TEXT("Hello");   /* "Hello" or L"Hello" by build */
    _tprintf(_TEXT("%s\n"), msg);   /* printf or wprintf by build */
    return 0;
}
```

Four things the table does not say on its own:

- **`<tchar.h>` is a Microsoft extension, not ISO C.** It does not exist on Linux or macOS. Code that depends on `TCHAR` / `_tprintf` is Windows-only; portable code picks `char` vs `wchar_t` (or UTF-8 `char`) explicitly.
- **`_UNICODE` and `_MBCS` must not both be defined.** They select mutually exclusive character models; defining both is a configuration error. With neither defined, the build is single-byte ASCII/SBCS.
- **`_UNICODE` (CRT) and `UNICODE` (Win32 API) are distinct macros.** The former switches the C runtime's `tchar.h` mappings; the latter switches the `A`/`W` suffixes in `windows.h` (`MessageBoxA` vs `MessageBoxW`). To make both the CRT and Win32 calls wide-character, define both — Visual Studio project settings normally do this together.
- **`_MBCS` is effectively deprecated** for new Windows code. Because it depends on a system code page, it cannot represent all Unicode characters at once. Modern Windows applications target Unicode directly (UTF-16 via `wchar_t`, or UTF-8 with a UTF-8 code page / wide API conversion), which is why the `_UNICODE` → `wprintf` column is the one that matters today. Note also that `_tprintf` in a `_UNICODE` build is `wprintf`, so the `setlocale` and byte/wide stream-orientation rules above apply to it directly.

## `gets` was removed, not replaced by a portable `gets_s`

`gets` cannot be made safe: it has no length parameter and stops only at `'\n'`, so any longer input overflows the destination. It was **removed** from the C standard in C11, not merely deprecated. Any code still calling `gets` has an unfixable stack buffer overflow (CWE-242) — that is a known critical vulnerability, not a "0day" (a 0day is an undisclosed, unpatched vulnerability).

`gets_s` is often cited as the replacement, but it belongs to **C11 Annex K** (bounds-checking interfaces), which is optional. MSVC implements it; glibc on Linux does not. Calling `gets_s` for portable code will fail to compile on glibc. The portable replacement is `fgets` with an explicit buffer size and newline removal:

```c
#include <stdio.h>
#include <string.h>

/* Read one line into buf; returns 0 on EOF with no data. */
int read_line(char *buf, size_t size)
{
    if (fgets(buf, (int)size, stdin) == NULL)
        return 0;
    size_t len = strlen(buf);
    if (len > 0 && buf[len - 1] == '\n')
        buf[len - 1] = '\0';
    return 1;
}
```

The same boundary rule applies across the `str*` family. `strcpy` and `strcat` take no destination size and are unsafe on untrusted input; prefer `snprintf`, `strncpy` with explicit termination, or `memcpy` plus a NUL you place yourself. `strlwr` and `strupr` in the notes are MSVC/POSIX extensions, not ISO C; use `<ctype.h>` `tolower`/`toupper` over each `unsigned char` for portable case conversion.

## Who is responsible for checking arguments?

The notes wrestle with where validation belongs. Separate two cases:

- **Calling C standard library functions.** The caller must pass valid, non-NULL pointers and a destination large enough for the result; violating that is undefined behavior by the library contract (C11 7.1.4 and each function's specification). It is not "a Microsoft rule." `if (p != NULL)` only rules out the null pointer — there is no portable way to test whether an arbitrary non-null address points to readable memory, so a program cannot generally validate addresses 2, 3, or 4 at runtime. The responsibility is structural: keep pointers valid by construction.
- **Designing a string type.** If you build a safe string abstraction (C++ `std::string`, MFC `CString`, or a checked C wrapper), the *designer* owns the checks — bounds, allocation, termination — so callers cannot easily corrupt memory. High-level languages bake this into the string type.

The three repeated lines "the caller must check argument validity" collapse to that single principle.

## `strlen` vs `sizeof`, and why an array name cannot be assigned

`strlen(s)` counts characters before the first `'\0'` and does not include the terminator. `sizeof arr` on a `char` array includes the terminator and returns the full allocation in bytes — but only while `arr` is still an array. Once passed to a function, it decays to a pointer and `sizeof arr` returns the pointer size, not the buffer size, so pass the capacity explicitly.

An array name is an address constant, not a modifiable lvalue: `cName = "Jack";` is a compile error. To fill a buffer, copy into it — `strncpy`, `snprintf`, `gets_s` (Windows only), or `fgets` as above.

## How a `while` loop becomes a conditional jump

At the machine level a loop is a conditional branch. A compiler typically emits a test that **jumps out** of the loop when the continuation condition is false (or equivalently jumps to the body while it is true). The notes express this as "when the condition holds, it does not execute and jumps." `goto` can reproduce that control flow directly:

```c
#include <stdio.h>

void GoToSimulateWhile(void)
{
    int nIndex = 0;
    const int nLoopCount = 10;

    while (nIndex < nLoopCount)
    {
        printf("While index: %d\n", nIndex);
        nIndex++;
    }

    nIndex = 0;
DOWHILE_START:
    if (nIndex >= nLoopCount)
        goto DOWHILE_END;       /* condition met -> skip the body */
    printf("Goto index: %d\n", nIndex);
    nIndex++;
    goto DOWHILE_START;
DOWHILE_END:
    return;
}
```

`if (nIndex >= nLoopCount) goto DOWHILE_END;` is the inverse of `while (nIndex < nLoopCount)`: once the index reaches `nLoopCount`, control jumps past the body. This is a useful mental model for how `while` lowers to a branch, not a technique to use in production — modern compilers generate the same machine code from the `while` form with far better readability.

## `strcmp`: test the sign, never the exact value

The C standard guarantees only the **sign** of `strcmp`'s return value: negative if `s1 < s2`, zero if equal, positive if `s1 > s2`. MSVC happens to return `-1`, `0`, `1`, but other implementations return the difference between the first differing bytes (or another positive/negative value). Write:

```c
if (strcmp(str1, str2) > 0) { /* str1 greater */ }
if (strcmp(str1, str2) < 0) { /* str1 smaller */ }
if (strcmp(str1, str2) == 0) { /* equal */ }
```

Never compare the result against `1` or `-1`.

One practical note on sizing: fixed `char name[32]` / `char name[64]` buffers give fast, predictable array access and simple layout, at the cost of wasted space when most names are short. That is the classic space-for-simplicity tradeoff; a variable-length string type avoids the waste but adds allocation and indirection. When unsure what type to use in a project, a string is often the flexible default, sized deliberately rather than arbitrarily.

## Worked examples

### Sorting a list of names

The notes sort an array of string pointers with selection sort and `strcmp`, swapping the pointers rather than the character data. Here is the corrected form using fictional names and `const char *` (string literals are read-only):

```c
#include <stdio.h>
#include <string.h>

int main(void)
{
    const char *names[] = {
        "Diana", "Alice", "Charlie", "Bob", "Eve"
    };
    const size_t nLen = sizeof(names) / sizeof(names[0]);

    for (size_t i = 0; i < nLen; i++)
    {
        for (size_t j = i + 1; j < nLen; j++)
        {
            if (strcmp(names[i], names[j]) > 0)
            {
                const char *tmp = names[i];
                names[i] = names[j];
                names[j] = tmp;
            }
        }
    }

    for (size_t i = 0; i < nLen; i++)
        printf("%s\n", names[i]);
    return 0;
}
```

The source claimed that sorting Chinese names this way follows alphabetical pinyin order. It does not: `strcmp` compares raw bytes. On UTF-8 strings that is Unicode code point order, which for CJK ideographs follows radical/stroke arrangement in the base block, not pinyin. To sort by a language's collation rules, call `setlocale(LC_ALL, "<locale>")` and use `strcoll` with an installed locale (or a collation library such as ICU), and note that locale names differ between Windows and Linux.

### Username and serial validation with a retry limit

This exercise has several bugs that would corrupt memory or break the login logic. The corrected version follows:

```c
#include <stdio.h>
#include <string.h>

#define NAME "Jack"
#define SERIALNUMBER "5134"
#define COUNT 3

static void clear_buffer(char *buf, size_t len)
{
    memset(buf, 0, len);
}

/* Read one line, stripping the trailing newline. */
static void read_line(char *buf, size_t size)
{
    if (fgets(buf, (int)size, stdin) == NULL)
    {
        buf[0] = '\0';
        return;
    }
    size_t n = strlen(buf);
    if (n > 0 && buf[n - 1] == '\n')
        buf[n - 1] = '\0';
}

int main(void)
{
    char cName[64] = {0};
    char cSerialNum[32] = {0};
    int nCount = COUNT;

    while (1)
    {
        clear_buffer(cName, sizeof cName);
        clear_buffer(cSerialNum, sizeof cSerialNum);

        printf("Enter name:\n");
        read_line(cName, sizeof cName);
        printf("Enter serial number:\n");
        read_line(cSerialNum, sizeof cSerialNum);

        if (strcmp(cName, NAME) == 0 && strcmp(cSerialNum, SERIALNUMBER) == 0)
        {
            printf("Login successful\n");
            break;                 /* stop on success */
        }

        nCount--;
        if (nCount <= 0)
        {
            printf("No attempts left, exiting\n");
            break;
        }
        printf("Login failed\n");
        printf("Attempts remaining: %d\n\n", nCount);
    }
    return 0;
}
```

What was wrong in the source:

- `#define COUNT 3;` has a trailing semicolon, so `int nCount = COUNT;` expands to `int nCount = 3;;`. Harmless here, but a macro should not carry a semicolon.
- `ClearArray(cSerialNum, 64);` passed 64 for a `char cSerialNum[32]` — a 32-byte buffer overflow on every iteration. Use `sizeof cSerialNum`.
- The `getchar()` loops had no length check, so any long input overflowed `cName` or `cSerialNum`; `chInput` was a `char`, which cannot reliably hold `EOF`, and hitting `EOF` looped forever. `fgets` with an explicit size fixes all three.
- On a successful match the code printed "Login successful" but did **not** `break`, then fell through to decrement `nCount`, print "Login failed", and prompt again — success was reported as failure. The `break` on success is essential.
- `printf("%s\n", cSerialNum);` echoed the secret input (debug leftover) and `#include <wchar.h>` was unused.
- Hardcoded credentials are fine for a console exercise, never for real authentication.
