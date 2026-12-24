---
title: "C Safe Input and Buffer Overflow: Why gets Is Gone and How to Read Lines"
description: "How an unbounded gets overwrites a saved return address, and how gets_s, scanf widths and scansets, fgets, getchar, and stdin clearing prevent it."
slug: c-buffer-overflow-and-safe-input
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-24T16:13:31.000Z"
updatedAt: "2026-12-24T16:13:31.000Z"
sources:
  - title: "Program Memory Layout, Scope, and Lifetime"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/MvR2wn3YQicht6k5od5cvuTYnHe"
    accessed: "2026-12-25"
corrections: []
---

## How one `gets` call lets input take over execution

A buffer overflow is not a crash waiting to happen. With the right input it is a way to choose where the program resumes after a function returns.

The original VC6.0 + WinHex experiment makes the mechanism concrete. The program is four lines:

```c
int main()
{
    char szBuf[8];
    gets(szBuf);
    system("pause");
    return 0;
}
```

`szBuf` is 8 bytes on `main`'s stack frame, starting at `0x0019FF28` in that build. `gets` has no length parameter, so it writes until it sees a newline. Feeding `1111111aaaa` lays out the stack like this:

| Address | Bytes | Meaning |
| --- | --- | --- |
| `0x0019FF20`..`0x0019FF27` | `CC CC CC CC CC CC CC CC` | `int 3` fill below the buffer |
| `0x0019FF28`..`0x0019FF2F` | `31 31 31 31 31 31 31 31` | `szBuf[8]` — eight `'1'` characters (`0x31`) |
| `0x0019FF30`..`0x0019FF33` | `61 61 61 61` | four `'a'` characters spilling past the buffer |
| `0x0019FF34`..`0x0019FF37` | `28 FF 19 00` | saved return address, now `0x0019FF28` |

The four extra `'a'` bytes are harmless padding; the important overwrite is `28 FF 19 00` at `0x0019FF34`, little-endian for `0x0019FF28` — the address of `szBuf` itself. When `main` executes `ret`, the CPU pops that value into `EIP` and resumes execution at the start of the buffer. The `'1'` bytes are now code: `31 31` decodes as `xor dword ptr [ecx], esi`, followed by `50` (`push eax`), `10 40 00` (`adc byte ptr [eax], al`), and so on. The console prints `1111111aaaa` and then whatever those decoded instructions happen to do.

That is the whole idea behind control-flow hijacking: overflow a stack buffer far enough to replace the saved return address, then arrange for the bytes you wrote to be valid instructions at the address you jump to. The same root cause produces three outcomes depending on the data — a crash, a denial of service, or controlled execution. Reliable exploitation is a different matter on modern systems.

**The fixed addresses in the note are a property of that environment, not a rule.** `0x0019FF20` as `main`'s stack start and `0x00400000` as the PE base address hold in VC6.0 default 32-bit builds because there is no ASLR and the base address is not randomized. On current Windows builds ASLR randomizes both the module base and the stack, stack cookies (`/GS`) detect overwritten return addresses, and DEP/NX marks the stack non-executable. Do not rely on hardcoded stack addresses; the mechanism is still worth understanding because the bug — unbounded input into a bounded buffer — is unchanged.

## `gets` was removed, not merely discouraged

`gets` cannot be used safely. There is no length argument, so no caller and no library can bound the write; the only thing that stops it is a newline or EOF in the input stream. C99 deprecated it and **C11 removed it from the standard entirely**. Any code that still compiles it does so only through a legacy C runtime or a compiler extension.

If you see `gets(cName)` in a codebase, do not try to "fix" it by making the buffer bigger. Replace it with a call that takes a capacity.

## `gets_s`: bounded, but optional

`gets_s` is the C11 Annex K bounded replacement, implemented by MSVC:

```c
char cName[8];
gets_s(cName, 8);
```

It reads at most `n - 1` characters into an `n`-byte buffer, appends `'\0'`, and consumes the newline. If the line is too long — more than `n - 1` characters before the newline (eight or more for `gets_s(cName, 8)`), so the `n - 1` limit is hit without seeing a newline or EOF — `gets_s` calls the constraint handler, which by default aborts the process. This is the "assertion" the note describes. It does not silently truncate.

Two caveats the note leaves out:

- **Annex K is optional.** Microsoft ships it; glibc does not. `gets_s` is not portable C, so code that uses it will not build with gcc/clang on Linux.
- Because overflow triggers the constraint handler, an attacker who controls input length can still force a crash (denial of service) even though the memory corruption is gone.

For portable code, use `fgets`.

## `scanf`: width limits, and scansets that are not regular expressions

`scanf("%s", buf)` has the exact same defect as `gets`: `%s` reads until whitespace with no bound. Add a field width so the conversion cannot exceed the buffer minus the terminating NUL:

```c
char szBuf[11];
scanf("%10s", szBuf);   /* at most 10 chars + '\0' */
```

For `char szBuf[3][32]`, the correct width is `31`:

```c
char szBuf[3][32];
int iIndex;
for (iIndex = 0; iIndex < 3; ++iIndex)
{
    scanf("%31s", szBuf[iIndex]);
    discard_line();
}
```

`%s` stops at any whitespace, so it cannot read a line containing spaces, and it leaves the stopping whitespace in `stdin`. That is why the loop needs to clear the remainder of the line — see the section on clearing below. (Note that `rewind();` and `fflush();` as written with no arguments in the source do not compile; both require a `FILE *` argument.)

**The scanset examples in the note are syntactically wrong.** A scanset is `%[` ... `]`, and the width goes *between* `%` and `[`, not after `]`. There is no trailing `s` on a scanset. Correcting each line:

| Source (wrong) | Correct | Effect |
| --- | --- | --- |
| `scanf("%[0-9]7s")` | `scanf("%7[0-9]", buf)` | at most 7 decimal digits, stop at first non-digit |
| `scanf("%[a-z]7s")` | `scanf("%7[a-z]", buf)` | at most 7 lowercase letters |
| `scanf("%[2,9]7s")` | `scanf("%7[29]", buf)` | at most 7 chars, each `'2'` or `'9'` |
| `scanf("%[0-9,a-f]7s")` | `scanf("%7[0-9a-f]", buf)` | at most 7 hex digits |
| `scanf("%[^0]7s", szBuf)` | `scanf("%7[^0]", szBuf)` | at most 7 chars, none of them `'0'` |

The comma is a literal character inside `[...]`, not "or". Writing `%[2,9]` accepts `'2'`, `','`, and `'9'`; writing `%[0-9,a-f]` accepts commas too. Use `29` and `0-9a-f` (or `0-9A-Fa-f`) instead. A leading `^` negates the set, and `-` denotes a range when it is not the first or last character.

Scansets differ from `%s` in two ways that matter here: they do **not** skip leading whitespace, and they stop at the first character outside the set, leaving that character in `stdin`. Always bound them with a width and always check the return value, because a scanset can match zero characters.

## Clearing `stdin`: `fflush(stdin)` is undefined, `rewind(stdin)` does not clear

The note repeats one piece of advice several times: "use `fflush(stdin)` on old versions, `rewind(stdin)` on new versions, this is the standard way to clear the buffer." Both halves are wrong.

- **`fflush(stdin)` is undefined behavior in standard C.** `fflush` is defined for output streams (and, in C99, for update streams last operated on by input). Microsoft's CRT happens to define it on `stdin` as discarding buffered input, which is why the habit spread in VC6.0-era code. It is a platform extension, not portable C.
- **`rewind(stdin)` does not discard unread input.** `rewind` sets the file position indicator back to the beginning of a stream; it is meant for seekable files. A terminal or pipe is usually not seekable, so `rewind(stdin)` either fails or does nothing useful to the characters still waiting in the input buffer. Calling `rewind()` with no argument, as in the source snippet, is a compile error.

The portable way to discard the rest of a line is to consume characters until a newline or EOF:

```c
#include <stdio.h>

void discard_line(void)
{
    int ch;
    while ((ch = getchar()) != '\n' && ch != EOF)
    {
        /* discard */
    }
}
```

`ch` must be `int`, not `char`, so that `EOF` (typically `-1`) is distinguishable from every byte value `0..255`. Checking `EOF` prevents an infinite loop when the stream ends without a newline. If you control the whole input path, the cleanest design is to avoid mixing `scanf`, `gets`, and `getchar` at all: read each line with `fgets` and parse it in memory.

## `fgets`: the portable line reader

`fgets(cName, 8, stdin)` reads at most `7` characters from `stdin`, stops early after a newline, always appends `'\0'`, and **keeps the newline** in the buffer if there was room for it:

- Short line (`"abc\n"`): buffer holds `'a' 'b' 'c' '\n' '\0'`.
- Exactly 7 characters before the newline: buffer holds those 7 characters plus `'\0'`; `'\n'` stays in `stdin`.
- Longer line: first 7 characters plus `'\0'`; the remainder stays in `stdin` and must be discarded if you loop.

Two corrections to the note's wording: the newline is `'\n'` (`0x0A`), not `\10` (that octal escape is `0x08`, backspace). And `fgets(szBuf, sizeof(szBuf), stdin)` bounds the read by the whole array size, not by a hardcoded `7` — use `sizeof` only when `szBuf` is an actual array in scope, never when it has decayed to a pointer parameter.

Because `fgets` retains `'\n'`, strip it before comparing or storing the string:

```c
#include <stdio.h>
#include <string.h>

char cName[8];
if (fgets(cName, sizeof(cName), stdin) != NULL)
{
    cName[strcspn(cName, "\n")] = '\0';
    discard_line();   /* only needed if the line may exceed 7 chars */
}
```

`strcspn` returns the number of characters up to the first `'\n'`, or the full length when there is none, so overwriting that position with `'\0'` is safe in both cases. `discard_line()` matters only when you expect lines longer than `sizeof(cName) - 1`; call it unconditionally and a short next line gets swallowed, so decide based on whether the buffer ended in a newline.

## `getchar`: one character at a time, with bounds

`getchar` reads a single character and returns it as an `unsigned char` converted to `int`, or `EOF` on failure. The note's loop shows the right idea but has three defects: `char chInput` cannot reliably hold `EOF`, there is no `EOF` check, and there is no explicit terminator after the loop.

```c
#include <stdio.h>

char cName[5] = {0};
int iNameIndex = 0;
int chInput;

while ((chInput = getchar()) != '\n' && chInput != EOF && iNameIndex < 4)
{
    cName[iNameIndex++] = (char)chInput;
}
cName[iNameIndex] = '\0';
discard_line();   /* drop the rest of the line if it was longer than 4 chars */
```

`iNameIndex < 4` reserves one byte of `char cName[5]` for the NUL terminator. On the common platforms where `char` is signed, storing `EOF` into a `char` would turn `-1` into a valid-looking byte and break the loop condition; keeping `chInput` as `int` avoids that.

## Rewriting the name / serial-number loop

The note's `main` combines several of these mistakes in one sample: it calls `gets(cName)` and then immediately overwrites `cName` with an unbounded `getchar()` loop, does the same for `cSerialNum[32]`, uses `char` for `chInput`, has no index limits, prints Chinese prompts inside an infinite loop with no exit, and comments that `'\n'` is "allocated on the stack". Here is the same interaction written safely and in English:

Detecting truncation has to happen *before* stripping the newline, because once `'\n'` is gone you cannot tell whether `fgets` stopped at a newline or at the width limit:

```c
#include <stdio.h>
#include <string.h>

static void discard_line(void)
{
    int ch;
    while ((ch = getchar()) != '\n' && ch != EOF)
    {
        /* discard */
    }
}

static void read_line(const char *prompt, char *buf, size_t cap)
{
    size_t len;

    printf("%s", prompt);
    if (fgets(buf, (int)cap, stdin) == NULL)
    {
        buf[0] = '\0';
        return;
    }
    len = strlen(buf);
    if (len > 0 && buf[len - 1] == '\n')
    {
        buf[len - 1] = '\0';
    }
    else
    {
        discard_line();   /* line was longer than cap - 1 */
    }
}

int main(void)
{
    char cName[64];
    char cSerialNum[32];

    read_line("Enter name: ", cName, sizeof(cName));
    read_line("Enter serial number: ", cSerialNum, sizeof(cSerialNum));
    printf("Name: %s, Serial: %s\n", cName, cSerialNum);
    return 0;
}
```

Now neither buffer can be overrun, the prompts are English, and there is a defined exit.

## Two stray claims worth correcting

Two one-line claims sit next to the overflow example in the note and are both false:

- **"`'\n'` is allocated on the stack."** `'\n'` is a character constant of type `int` with value `10`; it is a compile-time value, not an object with storage on the stack. Even a string literal such as `"\n"` has static storage duration and lives in a read-only data area, not in a stack frame. What *is* on the stack is the local `char` array that your input is written into.
- **"The result of an assignment operation is an lvalue."** In C, an assignment expression yields the *value* of the left operand after assignment, and that result is not an lvalue — `(a = b) = c` is a constraint violation in C. C++ differs: it returns an lvalue reference, which is why chained assignment compiles there.

## Reliability comes before disk space and speed

The note lists program quality criteria in order: reliability, stability, disk space, efficiency. That ordering is the reason to spend a few extra lines on bounded input. An unbounded `gets` is smaller and faster than a checked `fgets`, and completely unacceptable the moment untrusted input reaches it. Guard the buffer first; optimize the rest later.
