---
title: "C Strings: Character Arrays, Terminators, and Library Functions"
description: "How C stores strings in char arrays, why the terminator matters, how scanf and gets_s bound input, and what the byte and wide-string library functions do."
slug: c-strings-character-arrays-and-library-functions
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T17:41:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Strings and String Functions"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/B47jw5J17iq6NekcWudcXkMQnmb"
    accessed: "2026-12-17"
corrections: []
---

C has no string type. A string is a `char` array whose last meaningful byte is `'\0'`, and every string function relies on that sentinel. The notes cover the representation, the input functions, and a list of library calls; the attached worksheet then exercises the same calls. This article keeps the language rules and the seven library demonstrations. The twelve programs that scan, filter, and analyse strings are covered in the companion article on string exercises.

## A string is a char array with a terminator

`char cArray[5];` declares five bytes. Indexing works like any other array: `cArray[0] = 'h';` writes one byte. Two spellings of initialisation matter:

```c
char cArray[5] = {'h','e','l','l','o'};  /* five bytes, no '\0' */
char cAry[]    = {'h','e','l','l','o'};  /* size 5, no '\0' */
char s1[]      = {"hello"};              /* size 6 */
char s2[]      = "hello";                /* size 6 */
```

The notes say the compiler adds `'\0'` automatically. That is true for a string literal, not for a brace list of characters. `sizeof cAry` is 5 and `sizeof s2` is 6 on every conforming implementation. A `strlen` on `cAry` reads past the array until it happens to meet a zero byte; in a test build the value came back as 6, which is already one byte beyond the object. A brace list is fine when you want raw bytes, but it is not a string until you leave room for and store a terminator.

The notes write `Char cArray[] = "hello";` twice with a capital `C`. C is case sensitive; `Char` is an unknown type name. The declaration is `char cArray[] = "hello";`.

A convention worth keeping from the notes: prefix a buffer that holds a string with `sz`, as in `char szName[64]`. It does not change the type, but it tells a reader that `strlen` and `%s` are expected and that a terminator must exist.

### Escape sequences

The notes give four examples and mislabel two of them:

```c
char ch1 = '\x07';  /* hexadecimal escape, value 7 */
char ch2 = '\7';    /* OCTAL escape, value 7 — not decimal */
char ch3 = '\0';    /* OCTAL escape, value 0 — not decimal */
```

`\x` introduces a hexadecimal escape; a leading zero is not required. A backslash followed by one to three octal digits is an octal escape. There is no decimal escape form in C. `printf("%c", 7)` writes the BEL character, the same byte as `'\x07'` and `'\7'`; the notes' `char sz[64] = {"hello \x07 \x08 world"}` therefore embeds control bytes, not printable text.

`%c` takes an `int`, and a `char` argument is promoted to `int`. That is why `printf("%c", 'A')` and `printf("%c", 65)` both work.

## Printing and reading strings

`%s` reads bytes until a `'\0'`. Passing a `char` array with no terminator makes `printf` read beyond it. On input, `%s` has the opposite problem: it keeps writing until it sees whitespace, so the destination must be large enough for the longest possible token plus the terminator.

```c
char sz[46] = {0};
scanf("%45s", sz);
```

The width `45` is correct for `char[46]`: `scanf` stores at most 45 characters and then writes the `'\0'`. The notes first show `scanf("%s", sz)` and say that "no matter how large the array is, it may not be enough, so truncate after the fact". There is no after-the-fact truncation. The bound belongs in the format string, before the read. Without it an overlong token writes past `sz` before your code can inspect anything. Also check the return value: `scanf` returns the number of conversions, so 0 means the input did not match.

`scanf("%s", sz)` and `gets_s` stop at whitespace. Neither reads a line with spaces into a single buffer.

### getchar keeps the newline and the EOF

The notes' input loop has two defects:

```c
while (1) {
    char c;
    c = getchar();
    printf("The output character is: %d\n", c);
}
```

`getchar` returns `int`, not `char`. `EOF` is a negative `int` value that cannot be represented as a plain `char` on implementations where `char` is unsigned. Storing the result in `char` can turn `EOF` into an ordinary byte, so the loop can never recognise the end of the stream. The loop also has no exit condition. For the input `abcd` followed by Enter, the notes show 97, 98, 99, 100 and 10 — the last line is the newline, which is a real character and is not consumed by `%s`. A correct loop is:

```c
int c;
while ((c = getchar()) != EOF) {
    printf("value: %d\n", c);
}
```

`putchar` takes an `int` and writes one byte. It does not append a newline. `puts` writes a string and then a newline; `printf("%s", "hehe")` writes the string with no newline. The notes' examples are right on this point.

### gets is gone; gets_s is optional

`gets(account)` is unsafe: it has no size parameter, so no buffer can be declared large enough. It was deprecated in C99 and removed in C11. Do not use it, even in a worksheet.

`gets_s` is the bounded replacement from Annex K:

```c
char account[64];
gets_s(account, 63);   /* at most 62 chars + '\0' */
scanf("%63s", &account[0]);
```

The second argument is the size of the destination in bytes, not the maximum number of characters. It reads at most `n - 1` characters, then stores `'\0'`, so `63` for `char[64]` is correct. `gets_s` is optional in the C standard and is present in MSVC, not in every C library. For portable code use `fgets(account, sizeof account, stdin)` and strip the trailing `'\n'` if you do not want it.

## The library calls in the notes

These are byte-string functions unless marked wide. The notes list their names but not their contracts; the differences below are what matter at a call site.

- `strcpy(dest, src)` copies through the terminator. `dest` must have room for `strlen(src) + 1` bytes.
- `strncpy(dest, src, n)` writes at most `n` bytes. If `src` is shorter it pads with `'\0'`; if `src` is at least `n` bytes long it writes no terminator, so set `dest[n - 1] = '\0'` yourself.
- `strcat` and `strncat` append; `strncat` always writes a terminator. The destination must have room for the existing contents, the appended characters, and the terminator.
- `strlen` returns `size_t`, not `int`. Print it with `%zu`. The notes assign it to `int nLen`, which is harmless for short strings but needs a cast for large ones.
- `strcmp` compares byte values and returns a negative, zero, or positive `int`. It is not a general collation order. `wcscmp` is the wide counterpart.
- `strstr` returns a pointer into the original string or `NULL`. The notes print the result with `%s` without checking for `NULL`; `%s` on a null pointer is undefined behaviour.
- `atoi` and `atof` report no errors. `atof` returns `double`, not `float`: on MSVC 14.39 `sizeof(atof("1.5"))` is 8. Use `strtol` and `strtod` when a bad conversion must be detected.
- `strtol(s, &end, base)` accepts base 0 for decimal, octal, and hexadecimal, and base 2 for strings of binary digits. With base 0, MSVC 14.39 in C17 mode parses `"0b1010"` as 0; the `0b` prefix is a C23 literal spelling, not a base-0 prefix in older modes. Check `end` to see what was consumed.
- `toupper` and `tolower` take an `int` whose value must be representable as `unsigned char`, or `EOF`. Passing a negative `char` directly is undefined behaviour; cast to `(unsigned char)` first.
- `strlwr` and `strupr` are not ISO C. MSVC accepts them as deprecated POSIX names for `_strlwr` and `_strupr` (compiler warning C4996). `wcslwr` and `wcsupr` are non-standard in the same way. Use a loop with `tolower` or `toupper` for portable code.
- The `wcs*` family takes `wchar_t *`. MSVC uses 2-byte `wchar_t`, so `wcslen(L"abcdefgh")` is 8 and the array occupies 18 bytes.

## Worksheet 1–7: the library calls checked

The first seven programs in the attachment are demonstrations of the functions just listed. The code below keeps the original intent and fixes what does not compile or does not fit.

### 1. strcpy, strncpy, wcscpy, wcsncpy

The notes declare `char cSrc[] = "€nihao";` and copy it into `char cDest[8]`. In UTF-8 the source is 3 bytes for `€` plus 5 for `nihao` plus the terminator: `strlen` is 8 and `sizeof cSrc` is 9. `strcpy` into an 8-byte array writes one byte past the end. Size the destination from the source, or at least `char cDest[9]`.

The bounded variant is fine as written:

```c
char *cSrc1 = "nihao";
char cDest1[6];
strncpy(cDest1, cSrc1, 2);
cDest1[2] = '\0';
```

`strncpy` copies exactly two bytes here and adds nothing, so the explicit terminator is required. For the wide calls, `wchar_t wcSrc2[] = L"€ means dog";` has 11 wide characters and `wcDest2[12]` fits. `wcsncpy(wcDest3, wcSrc3, 5); wcDest3[5] = '\0';` is the same pattern as the narrow version.

### 2. strcat, strncat, wcscat, wcsncat

`strcat(cStrDest1, cStrSrc1)` on a 64-byte destination holding `"zhongguo"` and `" nihao"` is in bounds. `strncat` appends at most `n` characters and always terminates; the notes' `strncat(cStrDest2, cStrSrc2, 2)` appends `" n"`. The wide versions need `wchar_t` destinations, which the notes use, and `L"..."` literals. Printing them with `%ls` depends on the program's locale; if the wide characters do not appear, set a locale that supports them.

### 3. strlen, wcslen

`int nLen = strlen(cStrLen);` narrows a `size_t`. For `"nihao"` the value is 5, excluding the terminator, as the notes say. Store it in `size_t` and print with `%zu`. The same applies to `wcslen`; the wide string in the notes has 8 wide characters.

### 4. strcmp, wcscmp

The narrow comparison is correct: `"hella"` compares less than `"helli"` because `a < i`, so the program prints `cCompStr < cCompStr1`. The wide comparison is not. The notes call

```c
iRes = wcscmp(cCompStr, cCompStr1);   /* char arrays passed as wchar_t* */
```

MSVC 14.39 emits C4133 for both arguments and reads the `char` buffer as `wchar_t`. The fix is `wcscmp(wcCompStr, wcCompStr1)`, using the wide arrays declared just above it.

### 5–6. strlwr, wcslwr, strupr, wcsupr

All four names are non-standard; on MSVC they compile with C4996. The corrected spelling on that compiler is `_strlwr` and `_strupr`. Also fix the label in program 6: `wcsupr` converts to uppercase, but the notes say `wcslwr` converts to lowercase for the uppercase call. Program 5 lowercases `"ABcDiiiokJ"` to `"abcdiiiokj"`; program 6 uppercases it to `"ABCDIIIOKJ"`.

### 7. strstr, wcsstr

Both calls find `"two"` and print the rest of the string starting at that position. Add the check the notes omit:

```c
char *pos = strstr(cStr4, cSubStr);
if (pos != NULL) puts(pos);
```

The returned pointer refers into `cStr4`; modifying `cStr4` later invalidates the position. Program 19 in the companion article uses exactly this pattern to delete a substring.

## Check before you ship

- A string literal gets a terminator; a character brace list does not.
- `%s` on output needs a terminator; `%s` on input needs a width one less than the buffer size.
- `getchar` returns `int`: compare with `EOF` before using the value.
- `gets` was removed from C. Use `gets_s` where it exists or `fgets` everywhere.
- `atof` returns `double`; `strlen` returns `size_t`; `strncpy` may omit the terminator.
- `strlwr`, `strupr`, and their wide forms are not ISO C.
- Cast to `(unsigned char)` before `toupper`, `tolower`, `isalpha`, or friends.
