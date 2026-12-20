---
title: "C File I/O: Text, Binary, and the Seven Worksheet Programs"
description: "How fopen modes, fgets, fread, and fwrite work, why feof is checked after a read, and the bugs in all seven file exercises."
slug: c-file-io-text-and-binary
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:30:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Bits, Heap, and Files"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/T6z4wuSHriH025kREPZcpfU6nlt"
    accessed: "2026-12-17"
corrections: []
---

File I/O in C goes through a `FILE *` returned by `fopen`. The notes show both text and binary examples and the attachment adds seven programs. This article keeps the useful API details and fixes the places where the examples do not match the prompt or use undefined behaviour. Bit operations and heap allocation are in the companion articles.

## Opening and closing a stream

```c
FILE *pFile = fopen("D:\\13\\test.txt", "r+");
if (pFile == NULL) {
    fprintf(stderr, "open failed\n");
    return 1;
}
/* ... */
fclose(pFile);
```

The mode string matters:

- `"r"` reads an existing text file; `"w"` creates or truncates one for writing.
- `"r+"` opens an existing text file for both reading and writing. It does **not** create a missing file. The notes and several exercises open with `"r+"` and then write; that works only when the file already exists. Use `"w+"` when creation is intended.
- `"rb+"` and `"wb+"` are the binary equivalents. On Windows, binary mode disables newline translation.
- `"a+"` opens for reading and appending. Several worksheet programs use it to append to a second file.

Always check `fopen` and always `fclose` a stream you opened. The notes do both in most examples.

## Text output

`fprintf(pFile, "name:%s age:%d\n", "Zhang San", 10);` formats into the stream. `fputs` writes a string without a newline; `fputc` writes one character. `fflush` pushes buffered output to the operating system. The notes' examples are correct, apart from the `"r+"` mode noted above.

`\r\n` in the notes is a literal carriage return and newline. On Windows in text mode, writing `\n` is translated to `\r\n`, so writing `\r\n` can produce an extra carriage return. Prefer `\n` and let the mode handle it.

## Text input

```c
char sz[64] = {0};
while (fgets(sz, sizeof sz, pFile) != NULL) {
    /* process one line, including its trailing '\n' if present */
}
```

`fgets` keeps the newline when it fits. The notes call it twice and assume two lines exist; check the return value. `fscanf(pFile, "%s%s%s%s", sz0[0], ...)` in the notes has no field widths, so a long token overflows each 64-byte row. Use `%63s` for `char[64]`, or read lines with `fgets` and tokenise.

The exercises read from `stdin` with `gets(cArray)` where `cArray` is `char[1000]`. `gets` was removed in C11 because it cannot be bounded; use `fgets(cArray, sizeof cArray, stdin)` and strip the newline. The input loop in the notes' program 3 also stops only at `#`; if the input has no `#`, it walks past the terminator. Test for `'\0'` as well.

## Binary I/O

```c
size_t nRet = fwrite(p, sizeof(Point), nCnt, pFile);
```

`fwrite` returns the number of complete objects written. Check it against the requested count. The notes call `fflush` afterwards, which is harmless but not needed before `fseek` on the same stream if you use the usual seek-and-read pattern correctly.

To read back, reposition first:

```c
long pos = ftell(pFile);          /* current position, often used for size */
fseek(pFile, 0, SEEK_SET);        /* back to the beginning */
size_t got = fread(pRead, sizeof(Point), 20, pFile);
```

`ftell` returns the current position, not the file size by itself. The common size idiom is `fseek(f, 0, SEEK_END); long size = ftell(f); rewind(f);`. The notes assign the result of `fseek` to `int fileEnd` in two exercises; `fseek` returns 0 on success and nonzero on failure, so that variable is not a position. Use `ftell` for the position.

`feof(pFile)` becomes true only **after** a read has attempted to go past the end. Calling it before the read does not predict EOF, and using it as a loop condition causes one extra iteration. Check the return of `fread`/`fgets`/`fgetc` instead. The notes write `feof(pfile)` with a lowercase `f`; the variable is named `pFile`, and C is case sensitive.

## Worksheet programs

### Program 1: read a string from disk

`fgets(cArray, sizeof cArray, pFile)` and `fclose` are correct. The mode `"r+"` requires the file to exist; `"r"` is enough for reading. Check the `fgets` result before printing.

### Program 2: read a binary integer array

The program reads two `int` values with `fread(a1, sizeof(int), 2, pFile)` and prints them. That is correct if the file contains at least two binary `int` objects written by a compatible program. Check the returned count; the local `int a[5]` is never written and can be deleted.

### Program 3: uppercase a string and write it to a file

Beyond the `gets` problem, the program writes with `"r+"` and copies characters one by one. `toupper` from `<ctype.h>` with an `(unsigned char)` cast is better than subtracting 32, which only works for ASCII. When the copy can reach `char cArrayCopy[1000]`, bound the writes or allocate from the input length.

### Programs 4 and 5: merge and split files

Both find the length with `fseek(..., SEEK_END)` and `ftell`, rewind, then loop with `fgetc` and `fputc` until `index == fileLen`. That pattern is fine for small files. The split program alternates characters by `index % 2`, so it interleaves the data rather than storing the first half in one file and the second half in the other. If "average split" means contiguous halves, write the first `fileLen / 2` bytes to one output and the rest to the other. Check every `fopen`, `fgetc`, and `fputc`.

### Program 6: count sentences

`CountSentenceNumber` has three defects:

- `if (nLen == 1) { printf(...); return; }` returns no value from an `int` function. MSVC warns C4033 and C4715; the caller uses an indeterminate value.
- `char ch = *(pEnd + i);` is assigned and never used.
- The test counts a `'.'` followed by a non-letter. That misses a sentence ending at end-of-string or followed by a quote, and counts abbreviations such as `Dr. Smith`. A stated rule is needed before code can be correct.

The file loop reads with `fgets` and accumulates counts. Check `fgets` and use `ftell` only for the position; do not store `fseek`'s return in `fileEnd`.

### Program 7: count occurrences of a word

`SearchSubStrInSentence` uses:

```c
strcpy(pos, &pos[nSubStrLen]);
```

The source and destination overlap. `strcpy` does not guarantee correct behaviour for overlapping ranges; use `memmove(pos, pos + nSubStrLen, strlen(pos + nSubStrLen) + 1)`. Note that a raw substring search matches inside longer words, so `seweew` inside `seweeword` is counted unless you test word boundaries. The function also modifies its input buffer, which is fine here because `cArray` is local.

## Checklist

- Choose the `fopen` mode for the operation; `"r+"` does not create a file.
- Check `fopen`, `fgets`, `fread`, `fwrite`, and `scanf` results.
- Keep the newline from `fgets` or strip it deliberately.
- Use `ftell` for a position; `fseek` returns only success or failure.
- Test for EOF with the read result, not with `feof` before reading.
- Use `memmove` for overlapping copies and `%<width>s` for bounded token input.
