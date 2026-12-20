---
title: "C Pointer Exercises: Swaps, Traversal, and String Scans"
description: "Checked fixes to thirteen pointer worksheet programs: swapping, walking arrays, sorting, counting characters and words, and finding the longest word."
slug: c-pointer-exercises-swaps-traversal-and-scans
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:38:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Pointers"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/N5P3wFW0WiMFL8kI5wtc0qcmnn8"
    accessed: "2026-12-17"
corrections: []
---

The pointer worksheet has 13 programs. The first group swaps values through pointers, the second walks int arrays with `*(p + i)`, the third sorts arrays and strings, and the last group scans a string with a moving `char *`. Most of the code is sound. The failures are a too-small temporary buffer, a stray semicolon, a character compared with `NULL`, and a longest-word routine that subtracts null pointers. The representation and arithmetic rules are in the companion article on C pointers.

## Swapping through pointers

### Programs 1 and 2

`SwapNumber(int *px, int *py)` is correct: it saves `*px` in a local `int`, writes `*py` through `px`, then writes the saved value through `py`. Program 2 repeats the same steps with pointers to two locals read by `scanf`.

Two things are worth adding. Check the `scanf` return value — it should be 2 — and decide what to do if either pointer is `NULL`. Nothing in the current code dereferences a null pointer, but a reusable swap function should not assume its callers always pass valid addresses.

## Walking arrays

### Programs 3 and 4

Program 3 uses `*(nArray + i)` to print each element; program 4 uses `nArray[i]`. Both are correct and both produce the same output, because `a[i]` is defined as `*(a + i)`. Reading with `scanf("%d", &nArray[i])` writes into the array through its address. The `scanf` calls are unchecked; a non-numeric input leaves the corresponding element unmodified and the loop continues.

### Program 5: reverse an array through a pointer

```c
int nLen = sizeof(nArray) / sizeof(nArray[0]);   /* 5 */
int nIndex = nLen / 2;
int *pArray = nArray;
for (int i = 0; i < nIndex; i++) {
    int temp = *(pArray + i);
    *(pArray + i) = *(pArray + nLen - i - 1);
    *(pArray + nLen - i - 1) = temp;
}
```

This is right. The loop runs twice for five elements, swapping indices 0 and 4, then 1 and 3; index 2 stays put. `sizeof(nArray)` is the whole array here because `nArray` is still an array, not a parameter. If the array were passed to a function, `sizeof` would give the pointer size and the calculation would be wrong.

## Sorting

### Program 6: three strings

The bubble loop and the pointer expression `*(twiDimiss + j)` are fine: each row of `char [3][64]` decays to `char *`, and `strcmp` orders the rows. The temporary buffer is not.

```c
char temp[40] = {0};       /* rows are char[64] */
strcpy(temp, *(twiDimiss + j));
```

A string up to 63 characters can be read by `gets_s(twiDimiss[i], 63)`, but copying it into `char temp[40]` writes past the buffer. Make the temporary `char temp[64]`, or swap pointers to rows instead of copying contents. `gets_s` is MSVC-specific; `fgets` with the newline stripped is portable.

### Program 7: three integers

`*(iArray + j)` and `*(iArray + j + 1)` are used as the comparison and swap operands. The bubble bounds `i < 3 - 1` and `j < 3 - i - 1` are correct. `iTemp = *(iArray + j)` reads the element before it is overwritten. No change is needed beyond checking `scanf`.

## Scanning strings with a pointer

Programs 8 to 12 all walk the string with `char *pStr = cStr0; while (*pStr) { ...; pStr++; }`. That pattern is correct. The problems sit inside the loop.

### Programs 8 and 9: alphanumerics and letters

`isalnum(ch)` and `isalpha(ch)` count what the titles ask for when the input is ASCII. Both functions require an argument representable as `unsigned char` or `EOF`. If `char` is signed and a byte above 127 appears, passing `ch` directly is undefined behaviour. Write:

```c
if (isalnum((unsigned char)ch)) Count++;
```

Also include `<ctype.h>`; the worksheet relies on it being pulled in by another header.

### Program 10: spaces

`if (ch == ' ') Count++;` counts ASCII spaces only. Tabs and newlines are not spaces in this sense. That matches the prompt as written, and `gets_s` has already removed the newline.

### Program 11: characters that are neither letters, digits, nor spaces

The code contains a stray semicolon:

```c
if (ch == ' ' || isalnum(ch));
else { Count++; }
```

The semicolon makes the `if` body an empty statement. The `else` still belongs to the condition, so the program counts exactly the characters that are not spaces or alphanumerics — the intended result. The code works, but it says the opposite of what it appears to say. Write it directly:

```c
if (!(ch == ' ' || isalnum((unsigned char)ch))) Count++;
```

For `"a! b2"` the routine returns 1, counting only `!`. A test run confirmed that value.

### Program 12: word count

`int nLen = strlen(pStr);` gives a `size_t` value assigned to `int`; use `size_t` or cast explicitly. Three issues follow:

1. `if (*pStr != NULL)` compares a `char` with a null **pointer** constant. MSVC accepts it with warning C4047 and treats `NULL` as 0, so the program appears to work. Write `*pStr != '\0'`.
2. `char *preStr = NULL;` is never used.
3. The `nLen == 1` shortcut prints 1 for any single character, including `!`. A one-character input needs the same letter test as every other position.

The transition loop is otherwise the standard approach: count a word when a non-letter follows a letter, and add the final word when the terminator is reached. After the fixes, `"hello world"` returns 2. The `isalpha` calls also need the `(unsigned char)` cast from program 8.

## Program 13: longest word

This is the one program that needs a rewrite. As posted:

- `char cArray[64] = "    t  ";` is hardcoded, so the program does not read a string at all. The prompt says to input one.
- `pMaxBegin` and `pMaxEnd` are `NULL`, but the loop evaluates `pEnd - pStart > pMaxEnd - pMaxBegin`. Subtracting null pointers is undefined behaviour; MSVC happened to treat them as equal and the program printed something, but the value is not defined by C.
- The `nLen == 1` branch prints `%s` with the format string "words found" — word count — for a longest-word task.
- `strncpy(cArray1, pMaxBegin, pMaxEnd - pMaxBegin)` copies the bytes without adding a terminator. `cArray1` is zero-initialised, so the demo happened to print a terminated string, but a non-zero buffer would not.
- The range includes the spaces after `t`, so the posted program prints `longest=[t  ]` instead of `t`.
- `isalpha(*pEnd)` again needs the unsigned-char cast.
- The `main` comment calls the function `CountMaxWordNumber`, while the definition is `CountMaxWord`.

A corrected scan walks each word as a pair of pointers and copies only the letters:

```c
void LongestWord(const char *s, char *out, size_t out_size)
{
    const char *best_start = s, *best_end = s;
    const char *p = s;
    while (*p) {
        while (*p && !isalpha((unsigned char)*p)) p++;
        const char *start = p;
        while (*p && isalpha((unsigned char)*p)) p++;
        if (p - start > best_end - best_start) {
            best_start = start;
            best_end = p;
        }
    }
    size_t n = (size_t)(best_end - best_start);
    if (n >= out_size) n = out_size - 1;
    memcpy(out, best_start, n);
    out[n] = '\0';
}
```

With `"    t  "` it writes `t`; with `"one two three"` it writes `three`. Both outputs were checked by running the function. Keeping `best_start` and `best_end` pointing into the input avoids subtracting null pointers, and writing the terminator explicitly removes the `strncpy` trap.

## What the worksheet keeps getting wrong

- An uninitialised pointer is not a safe starting point; decide whether `NULL` or an immediate address is right.
- Pointer arithmetic stays inside an array; `sizeof` on a parameter is the pointer size, not the array size.
- `char[64]` rows need a `char[64]` temporary, not `char[40]`.
- `isalpha` and `isalnum` take an `(unsigned char)` argument.
- A semicolon after an `if` changes its meaning.
- `'\0'` ends a string; `NULL` is a pointer constant. They are not interchangeable.
- Subtracting null pointers is undefined, and `strncpy` does not add a terminator when the source fills the count.
