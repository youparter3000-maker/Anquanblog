---
title: "C Memory Inspection: Addresses, Endianness, and Uninitialised Values"
description: "What a hex editor shows, why byte order is a platform property, how alignment works, and why an uninitialised object is not reliable data."
slug: c-memory-inspection-and-endianness
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:44:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Data in Memory and Floating-Point Encoding"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/P6grwgSpNisXFBk75T5cnsesnYf"
    accessed: "2026-12-17"
corrections: []
---

A debugger or hex editor shows bytes, not variables. Reading that view correctly needs three ideas: addresses name bytes, byte order is a property of the target, and an object with no initialiser has an indeterminate value. The notes introduce all three with a short program and a hex-editor tour. This article keeps the useful parts and corrects the alignment and uninitialised-memory claims. Float encoding is in the companion article.

## What a hex editor shows

Tools such as 010 Editor and WinHex present an address bar, a data area, and a way to jump to an address. The address printed beside a row is the number of the first byte in that row; each later cell is the next consecutive address. That matches the C model: memory is byte-addressable, and consecutive byte addresses differ by one.

A hex display has no types. Four bytes can be an `int`, a `float`, part of a `double`, or four `char` objects. Interpretation comes from the expression you use to read them. This is why a program that prints `&n` and then inspects those bytes is useful: it tells you where the object starts and what representation it has.

## Printing addresses

```c
int n;
char c;
short sn;
printf("%p %p %p\n", (void *)&n, (void *)&c, (void *)&sn);
```

The notes call `printf("%p", &n)` without a cast. `%p` is specified for a `void *`; object pointers are convertible to `void *`, and casting makes the intent explicit. On MSVC it happens to work without the cast, but portable code should include it.

The notes say "MSVC defaults to four-byte alignment" after showing those addresses. That is not a general rule. Each type has its own alignment requirement: on MSVC x64, `alignof(int)` is 4, `alignof(short)` is 2, and `alignof(double)` is 8. The compiler places stack objects at addresses satisfying those requirements; it does not put every variable on a 4-byte grid. In one run, an `int` landed at an 8-aligned address, a `char` at the next lower 4-aligned slot, a `short` between them, and a `double` at an 8-aligned address.

For structs, the MSVC default packing is 8 bytes, which limits the alignment of members and can insert padding. Neither rule changes the size of a plain `int` or the address of a local variable in a predictable pattern.

## Endianness

The notes' definitions are right:

- **Little-endian**: the least significant byte is stored at the lowest address.
- **Big-endian**: the most significant byte is stored at the lowest address.

On the x64 MSVC target used here, the 32-bit value `0x12345678` appears in memory as `78 56 34 12`. The same value on a big-endian target would appear as `12 34 56 78`.

The notes add "determined by the compiler". More precisely, byte order is part of the target platform's ABI. A compiler for that platform follows it; choosing a different compiler does not switch a running machine's byte order. You observe it with `unsigned char *` pointed at the object, not by assuming a print order.

## Uninitialised values

The notes say an uninitialised object holds "residual data from the last use" and that "the CPU never clears memory". The second sentence is too strong and the first is not a behaviour you can rely on.

```c
int n;
printf("%d", n);   /* undefined behaviour */
```

An automatic object with no initialiser has an **indeterminate value**. Reading it is undefined behaviour. The bytes may contain data left by an earlier stack frame, they may contain a debug fill pattern, or the compiler may optimise the read away. MSVC debug builds with runtime checks fill stack bytes with `0xCC`, which is why an uninitialised `int` often prints `-572662307`; a release build can print anything. The operating system may also hand a process pages that were zeroed for security reasons. None of that is a C guarantee.

If you want to see what a byte pattern means, initialise the object deliberately:

```c
uint32_t value = 0x12345678u;
const unsigned char *bytes = (const unsigned char *)&value;
for (size_t i = 0; i < sizeof value; i++) printf("%02x ", bytes[i]);
```

That prints `78 56 34 12` on this target and is portable in the sense that it shows whatever order the target actually uses.

## Worksheet notes

- **Random roll call**: the attachment gives the title "Improve the random roll-call program" with no code, so there is nothing to review. A corrected version needs `srand(time(NULL))` once, a bounded index from `rand()`, and a checked input loop.
- **Viewing float memory**: the code prints addresses and `sizeof(float)` but never reads the bytes. Use the `unsigned char *` loop above, or `memcpy` into a `uint32_t`; the companion article shows both. The comment `float fMData = 3.25f; // 0x4050 ... why?` is answered there: 3.25 is `0x40500000`.
- **ASCII table**: `printf("%4c", i)` prints control characters as control characters, including a NUL at `i == 0`. Print the number with `%4d` and the glyph with a separate field; filter out non-printable codes or use `isprint((unsigned char)i)` from `<ctype.h>`. A five-column layout is a display choice, not part of ASCII.

## Checklist

- An address names a byte; a hex dump has no type information.
- Cast to `void *` for `%p`.
- Alignment belongs to the type and the target, not to one universal 4-byte grid.
- Little-endian puts the low byte at the low address; the platform decides.
- Never read an uninitialised object to discover what was there before.
- Inspect bytes through `unsigned char *`, not by interpreting arbitrary memory as another type.
