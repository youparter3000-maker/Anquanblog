---
title: "String Exercises: Sorting, Counting, and Word Analysis"
description: "Checked fixes to twelve string worksheet programs: sorting and extrema, character counts, filtering and trimming, word counts, reversal, and substring deletion."
slug: c-string-exercises-sorting-counting-and-word-analysis
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T17:40:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Strings and String Functions"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/B47jw5J17iq6NekcWudcXkMQnmb"
    accessed: "2026-12-17"
corrections: []
---

The attached worksheet has 19 numbered programs. Programs 1–7 demonstrate the standard string calls and are covered in the companion article on C strings. This article takes programs 8–19: sorting strings, counting and filtering characters, splitting words, and deleting a substring. The string representation rules — terminator, width-limited input, and `size_t` lengths — are the ones that article sets out.

## Sorting strings and finding extrema

### Program 8: sort five strings

The first version reads five `char[40]` buffers with `gets_s(cStrN, 39)`, stores their addresses in `char *twoDimission[5]`, and bubble-sorts the pointer array:

```c
if (strcmp(twoDimission[j], twoDimission[j + 1]) > 0) {
    char *temp = twoDimission[j];
    twoDimission[j] = twoDimission[j + 1];
    twoDimission[j + 1] = temp;
}
```

Swapping pointers is cheaper than copying 40-byte buffers, and the loop bound `j < 5 - i - 1` is correct. `strcmp` compares string contents; comparing the pointers themselves with `>` would sort by address, which has nothing to do with the text. The second version copies whole buffers with `strcpy`, which also works because each source fits in `char[40]`. It is pasted after `main` has returned, at file scope, so it cannot compile as written; move it into a function. Both versions depend on `gets_s`, which is MSVC-specific and reads at most 38 characters plus the terminator for a 39-byte size.

### Program 18: maximum and minimum string

The notes compare each string only with its immediate predecessor:

```c
int cmp = strcmp(twiDimiss[i], twiDimiss[i - 1]);
if (cmp > 0) pCharMax = twiDimiss[i];
if (cmp < 0) pCharMin = twiDimiss[i];
```

That finds local extrema, not global ones. For the six inputs `c, a, b, b, a, b` the program reports maximum `b` and minimum `a`; the actual maximum is `c`. Compare with the running extremes instead:

```c
if (strcmp(twiDimiss[i], pCharMax) > 0) pCharMax = twiDimiss[i];
if (strcmp(twiDimiss[i], pCharMin) < 0) pCharMin = twiDimiss[i];
```

With that change the same input reports maximum `c` and minimum `a`. The `scanf("%63s", &twiDimiss[i][0])` bound is correct for `char[64]`, but it splits input on whitespace, so a string containing spaces needs `gets_s` or `fgets`.

## Counting and filtering characters

### Program 9: count each character

The helper returns the index of the first match or `-1`. The main loop tests the wrong value:

```c
int nRe = IsContainCh(cStr1, 39, ch);
if (nRe == 0) { ... } else { ++nCountAry[nRe]; }
```

`0` means "found at index 0", not "found". For the input `banana`, every lookup returns `-1` because `cStr1` never receives its first character; the `else` branch then evaluates `nCountAry[-1]`, writing before the array. The test is `nRe == -1`:

```c
if (nRe == -1) {
    cStr1[nStr1UseIndex] = ch;
    nCountAry[nStr1UseIndex++] = 1;
} else {
    ++nCountAry[nRe];
}
```

The printed loop then uses `strlen(cStr1)` to find how many distinct characters there are, which is correct once `cStr1` is terminated.

The "alternative implementation" indexes a 128-entry table with `nCharCountAry[ch]`. If `char` is signed and the input contains a byte above 127, `ch` is negative and the index is out of bounds. Cast to `(unsigned char)ch` or declare the table with 256 entries and index it with `(unsigned char)ch`. The two implementations also each define `main`; they cannot live in one translation unit.

### Program 10: delete a specified letter

The prompt says "delete the specified letter" but the code hardcodes `char ch = 'a';`. It deletes every `a` from whatever string is entered. Read the target character as well, and decide whether the program should read a whole line or a single whitespace-delimited token. Since it uses `scanf("%39s", cStr0)`, a target of space can never be entered this way.

### Programs 11 and 12: lowercase and uppercase letters

Both loops compare against the literal ranges `'a'..'z'` and `'A'..'Z'`, which is correct for ASCII and is exactly what the exercises ask for. They are functions without a `main`, so they are snippets rather than complete programs. For a locale-independent version use `islower` and `isupper` with an `(unsigned char)` cast on the argument:

```c
if (islower((unsigned char)cStr0[i])) cStr1[nStr1Index++] = cStr0[i];
```

### Program 13: remove duplicate letters

This one uses the same `IsContainCh` helper but gets the test right: append a character only when `nRe == -1`. The first occurrence is kept, later ones are skipped, and `cStr1` stays terminated because it was zero-initialised. Program 9 is the same algorithm with a counter added; the difference in behaviour comes entirely from `== 0` versus `== -1`.

### Program 14: trim leading and trailing spaces

The notes scan forward from index 0 and backward from `strlen(cStr0) - 1`, then copy everything between the two positions. The forward scan has no bound check either: a string of 39 spaces ends with `nForSpaceCount == 39`, and the backward scan decrements `nBackSpaceCount` from 38 through `-1` and reads `cStr0[-1]`. Guard both scans:

```c
int back = (int)strlen(s) - 1;
while (back >= 0 && s[back] == ' ') back--;
```

With that change an all-space input produces an empty output. Note also that `gets_s` strips the newline, and the code trims ASCII space only; tabs and other whitespace are left in place.

## Word-level programs

### Program 15: count words

The first version uses `strtok(cArray, " ")`. `strtok` skips consecutive delimiters, so runs of spaces do not create empty tokens. It modifies its input by inserting `'\0'` characters, so the original line is lost after the loop, and it uses internal static state; do not interleave two `strtok` scans without switching to `strtok_s` or `strtok_r`.

The second version counts transitions from a letter to a non-letter:

```c
for (int i = 0; i < nLen + 1; i++) {
    if (i >= 1 && !isalpha(cArray[i]) && isalpha(cArray[i - 1])) nLetterNum++;
}
```

The `nLen + 1` bound is deliberate: at `i == nLen`, `cArray[i]` is the terminator, which is not alphabetic, so a word ending at the last byte is counted. For `"hello world"` the loop returns 2. Two fixes are still needed: include `<ctype.h>`, and cast the argument to `isalpha` to `(unsigned char)`, because passing a negative `char` is undefined behaviour. The second version is pasted at file scope after `main` has closed; move it into a function and keep only one driver.

### Program 16: longest word

The `strtok` loop keeps the longest token in `char *cMaxLetter`, which starts as `NULL`. An empty line, or a line of only spaces, produces no token, and `printf("%s", cMaxLetter)` then prints a null pointer. Initialise the result to `""` or test for `NULL` before printing. The comment at the top says "15."; it is program 16.

### Program 17: reverse a string

The loop from `strlen(cArray) - 1` down to `0` with `putchar(cArray[i])` is correct. Two small points: the index is `int`, which is important because a `size_t` index would never satisfy `i >= 0`, and the program prints no trailing newline. Add `putchar('\n')` after the loop if the output should end a line.

### Program 19: delete every occurrence of a substring

The long version walks the string with `strstr`, copies the untouched prefix, skips `strlen(cSubStr)` bytes, and repeats. On `cStr = "two threeone two fniho two"` and `cSubStr = "two"`, it produces:

```
 threeone  fniho 
```

The doubled spaces are in the input and are preserved; deleting a substring does not collapse whitespace. The code replaces them only if you ask it to.

The shorter version shown underneath is unsafe:

```c
strcpy(pos, &pos[nSubStrLen]);
```

Source and destination overlap. `strcpy` has no overlap guarantee, so the result is undefined even when it appears to work on your machine. Use `memmove(pos, pos + nSubStrLen, strlen(pos + nSubStrLen) + 1)` to shift the tail left, then call `strstr` again. Keep the `NULL` check from the long version: a first call to `strstr` that finds nothing must not enter the loop.

## What the worksheet keeps getting wrong

- A sentinel means "not found" (`-1` or `NULL`), not index zero. Program 9 tests `nRe == 0` and indexes before the array.
- Compare against the current maximum or minimum, not the previous element.
- Guard any backward scan at index zero; an all-whitespace input reaches it.
- `isalpha`, `islower`, `toupper`, and `tolower` take an `(unsigned char)` cast.
- `strcpy` cannot shift an overlapping tail; `memmove` can.
- Each complete program needs exactly one `main`.
