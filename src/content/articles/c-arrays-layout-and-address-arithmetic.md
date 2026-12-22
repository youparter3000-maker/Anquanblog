---
title: "C Arrays: Layout, Address Arithmetic, and Subscripting"
description: "C arrays: contiguous layout, alignment, address arithmetic, and multidimensional indexing, with corrected examples for searching, sorting, and PE parsing."
slug: c-arrays-layout-and-address-arithmetic
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-22T16:57:23.000Z"
updatedAt: "2026-12-22T16:57:23.000Z"
sources:
  - title: "Array Syntax and Principles"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/R3fFwxyn9iis15kcPPGcd6RBn2f"
    accessed: "2026-12-23"
corrections: []
---

## What an array is

An array represents multiple things along the same dimension. A `struct` (or a class in C++) represents different dimensions of one thing: a height and a weight belong to one person, while an array of heights holds the same measurement across many people.

Every element of an array has the same type and the same size. The elements occupy a single contiguous, non-overlapping block of memory, in index order. That uniformity is what makes `sizeof(array) == count * sizeof(element)` exact, and it is what lets the compiler turn `a[n]` into a single address calculation.

Dimensionality is a modeling choice:

- A one-dimensional array models a line.
- A two-dimensional array models a plane.
- A three-dimensional array models a volume.

A multi-dimensional array is nothing more than an array whose elements are themselves arrays. An `int[3][4]` is an array of 3 elements, each of type `int[4]`.

## Alignment, and why `char cArr[3]` takes 3 bytes

Two different ideas get conflated in the source notes: **alignment** and **permission bits**.

An object of type `T` has an alignment requirement: its address must be a multiple of `alignof(T)`. On 32-bit x86 with the cdecl/MSVC ABI, the stack is typically 4-byte aligned; on x86-64 (both Win64 and System V AMD64) the stack pointer is 16-byte aligned at call boundaries. These are ABI rules, not a property you can read off a raw address.

Alignment explains why the low bits of a properly aligned address are zero: 4-byte alignment clears the low 2 bits, 16-byte alignment clears the low 4 bits. **Those low bits do not "hold permissions."** Permissions (read, write, execute, user/supervisor) live in page-table entries (PDE/PTE) and protection flags, not in the virtual address. On 32-bit x86 with 4 KiB pages, the low 12 bits of a linear address are the page offset — real address bits — and the high 20 bits select the page. On x86-64, canonical user/system addresses are 48 bits (57 with LA57), sign-extended to 64; they are not "high 60 bits of address space." The hardware description in the Intel manuals defines alignment and paging; the OS implements paging from it, and the compiler follows the platform ABI.

`char cArr[3]` needs exactly 3 bytes. `char` has size 1 and alignment 1, so the elements sit at 1-byte strides with no padding between them (`sizeof cArr == 3`). The array object itself only needs 1-byte alignment, although a local array on the stack may happen to land on a 4- or 16-byte boundary because of the stack ABI. Do not confuse the element stride with the address of the array object.

## Usual arithmetic conversions

When two arithmetic types meet in a binary operation, C converts both to a common type before computing:

- `int` + `float`: the `int` is converted to `float`, result is `float`.
- `float` + `double`: the `float` is converted to `double`, result is `double`.

The general rule (C11 6.3.1.8) picks `long double`, else `double`, else `float` if any operand has that type; otherwise it applies integer promotions. One consequence worth knowing: `float` has a 24-bit significand, so converting a 32-bit `int` to `float` can silently lose low-order precision even though the operation is well defined.

## The array name is an address constant

In most expressions the identifier `cArr` decays to a pointer to element 0. That pointer value is **not a modifiable lvalue**: `cArr = something` is a compile error. It is an address constant, and it can take part in arithmetic (`cArr + 1`, `cArr[2]`, `(2)[cArr]`).

The source note says arithmetic, bitwise, and logical operators on constants "produce constants." More precisely, an expression built solely from compile-time constants is a constant expression; but the practical point about an array name is narrower and more useful: its decayed address is fixed for the lifetime of the array, so you can compute from it but never assign to it.

The exceptions where an array name does *not* decay to a pointer are `sizeof cArr`, `_Alignof`, unary `&cArr`, and using a string literal to initialize a character array. In those contexts you get the array object, not a pointer.

Initialize arrays with expressions or function return values on separate lines when you want to debug them:

```c
int a[3];
a[0] = get_first();
a[1] = get_second() + 1;
a[2] = 42;
```

C99 allows non-constant expressions inside an initializer list (`int a[3] = { get_first(), get_second() + 1, 42 };`), so splitting the assignments is not required by the language. It is a debugging aid: each statement gets its own source line, so you can set a breakpoint and inspect the intermediate values.

## The sign of a remainder follows the dividend

In C99 and later, integer division truncates toward zero, so `a / b` and `a % b` satisfy `a == (a / b) * b + (a % b)`. The remainder takes the sign of the dividend `a`, not the divisor `b`. (Before C99 the sign of a remainder with a negative operand was implementation-defined.)

```c
#include <stdio.h>

int main(void)
{
    printf("%d\n",  10 %  3);   /*  1  (quotient  3) */
    printf("%d\n", -10 %  3);   /* -1  (quotient -3) */
    printf("%d\n",  10 % -3);   /*  1  (quotient -3) */
    printf("%d\n", -10 % -3);   /* -1  (quotient  3) */
    return 0;
}
```

Check the second line by hand: `-10 = (-3) * 3 + (-1)`, so the remainder is `-1`. Two's-complement representation and discarding the carry out of the most significant bit are what make fixed-width addition and subtraction agree with modular arithmetic; `%` is defined on the mathematical quotient, not on the raw bit pattern.

## Indexing is address arithmetic

For a one-dimensional array `type ary[]`, the address of element `n` is:

```c
&ary[n] == (char *)ary + sizeof(ary[0]) * n
```

Equivalently, in typed pointer arithmetic, `&ary[n] == ary + n`. Because indexing starts at 0, there is no subtraction: the 0-based offset is already `n`. (A 1-based formula would be `base + size * (n - 1)`.)

The source writes this as `(int)cArr + sizeof(type) * n`, which carries three problems:

1. **Casting a pointer to `int` is 32-bit-only.** On 64-bit systems `int` is still 32 bits and truncates the address. If you need the address as an integer, use `uintptr_t` from `<stdint.h>`; otherwise stay in pointer arithmetic.
2. **`%p` expects `void *`.** Passing an `int` or `int *` to `%p` is undefined behavior; cast the argument to `(void *)`.
3. **Out-of-bounds addresses are undefined behavior.** Forming `&nArr[-2]` or `&nArr[n + 100]` for a 5-element array is UB even if you never dereference it. Only indices `0..length` are legal to form, and index `length` (one past the end) may be formed but not dereferenced. The line that reads `nArr[(0x00400000 - (int)nArr) / sizeof(int)]` reaches into arbitrary low memory and will fault on any modern protected OS.

Here is the same idea written with defined behavior:

```c
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    int nArr[] = {10, 20, 30, 40, 50};
    int n = 3;

    /* Syntax and mechanism produce the same address and the same code. */
    printf("%p\n", (void *)&nArr[2]);
    printf("%p\n", (void *)((char *)nArr + sizeof(int) * 2));

    printf("%p\n", (void *)&nArr[n]);
    printf("%p\n", (void *)((char *)nArr + sizeof(int) * n));

    /* 2[nArr] is *(2 + nArr), identical to nArr[2]. */
    printf("%p\n", (void *)&(2)[nArr]);
    printf("%d\n", 2[nArr]);

    /* Integer address, using uintptr_t rather than int. */
    uintptr_t addr = (uintptr_t)nArr + sizeof(int) * n;
    printf("%p\n", (void *)addr);

    return 0;
}
```

`&(2)[nArr]` is valid C, not a curiosity to avoid: subscripting is defined as `*((E1) + (E2))`, and addition commutes.

## Indirect access: `[]`, `*`, and `->`

Three operators reach through an address:

- `a[i]` — subscript: `*(a + i)`
- `*p` — dereference a pointer
- `p->m` — member access through a pointer to struct: `(*p).m`

Swapping two values requires this indirect access: you work through addresses (`&a`, `&b`) rather than the parameter copies, so the caller's objects change. Without indirection, a function only receives copies of the values.

## Array parameters decay to pointers

Pass a constant to a value parameter and the parameter is still a modifiable variable, initialized from a copy:

```c
int add(int n)
{
    n++;
    n += 3;
    return n;
}

add(3);   /* n is a local copy of 3; n++ is fine */
```

An array parameter is adjusted to a pointer parameter, so it too is a modifiable local variable:

```c
int add(int arr[])   /* adjusted to: int *arr */
{
    arr++;           /* moves the local pointer, not the caller's array */
    return *arr;
}
```

This is why the first dimension of an array parameter is omitted: `int arr[]` and `int *arr` are identical in a parameter list, and `sizeof arr` inside the function gives the size of a pointer, not the array. Pass the length explicitly:

```c
int sum(const int arr[], size_t len)
{
    int total = 0;
    for (size_t i = 0; i < len; i++)
        total += arr[i];
    return total;
}
```

Higher dimensions cannot be omitted, because the compiler needs the row stride to compute `arr[i][j]`: `int matrix[][3]` is valid, `int matrix[][]` is not.

## Multidimensional arrays

For `type ary[N][M]`, element `ary[x][y]` lives at:

```c
(char *)ary + sizeof(ary[0]) * x + sizeof(ary[0][0]) * y
           == (char *)ary + sizeof(type) * (M * x + y)
```

Two expressions describe the same address, but with different pointer types:

```c
#include <stdio.h>

int main(void)
{
    int nArry[][3] = {{10, 20, 30}, {40, 50, 60}};  /* 2 rows x 3 cols */

    /* Same address value, different types:
       nArry    is int (*)[3], so nArry + 1    advances 12 bytes (sizeof(int[3]))
       nArry[0] is int *,      so nArry[0] + 1 advances  4 bytes (sizeof(int)) */
    printf("%p\n", (void *)nArry);
    printf("%p\n", (void *)nArry[0]);
    printf("%p\n", (void *)(nArry[0] + 1));
    printf("%p\n", (void *)(nArry + 1));

    int x = 1, y = 2;   /* 3 * 1 + 2 == 5 */
    printf("%p\n", (void *)&nArry[x][y]);                 /* syntax */
    printf("%p\n", (void *)&nArry[0][3 * x + y]);         /* flattened */
    printf("%p\n", (void *)((char *)nArry + sizeof(int[3]) * x
                                          + sizeof(int) * y));  /* mechanism */

    return 0;
}
```

The source used `nArry[2][2]` and `x = 2, y = 3` on a 2x3 array. Both rows and columns are out of bounds (`x` must be `0..1`, `y` must be `0..2`), so every one of those address expressions was undefined behavior. The `3 * x + y` reduction only gives a valid element when the flattened index stays within `0..N*M - 1`.

## Worked examples

The exercises below apply array indexing and address arithmetic. Each has been corrected to compile cleanly and avoid undefined behavior.

### Monkey and peaches

The recurrence is `f(1) = 1`, `f(n) = (f(n - 1) + 1) * 2`, with closed form `f(n) = 3 * 2^(n - 1) - 2`. Recursion and iteration must agree:

```c
#include <stdio.h>

/* Recursive form. Guard n < 1 so CalPeaCount(0) cannot recurse forever. */
int CalPeaCount(int nLoop)
{
    if (nLoop <= 1)
        return 1;
    return (CalPeaCount(nLoop - 1) + 1) * 2;
}

/* Iterative check of the same recurrence. */
void CheckPea(int nLoop)
{
    int an = 1;
    for (int i = 1; i < nLoop; i++)
        an = 2 * an + 2;
    printf("%d\n", an);
}

int main(void)
{
    CheckPea(10);
    printf("%d\n", CalPeaCount(10));   /* 1534 */
    return 0;
}
```

The first ten values are 1, 4, 10, 22, 46, 94, 190, 382, 766, 1534. On a 32-bit `int`, `f(31)` exceeds `INT_MAX`; use `long long` or `uint64_t` for larger `n`. (The original misspelled `CheckPea` as `ChekPea` and had no guard below `n = 1`.)

### Reading a fixed address and parsing the PE header

The source's second and fourth exercises treat a local array as a window into absolute memory — for example `nArray[(0x00400002 - (int)nArray) / sizeof(int)]` — to inspect the running executable's header at `0x00400000`. That only ever worked on 32-bit Windows with a PE linked at the default image base and ASLR disabled. Indexing outside the array object is undefined behavior in C, and on a modern OS with ASLR and page protection those addresses are not even mapped to your image.

The header layout it was probing is real, though. At the image base:

- Offset `0x00`: the DOS magic `"MZ"`, little-endian `0x5A4D`.
- Offset `0x3C` (60): `e_lfanew`, the RVA of the PE signature.
- At `e_lfanew`: the PE signature `"PE\0\0"`, low 16 bits `0x4550`.
- `e_lfanew + 40`: `AddressOfEntryPoint` in the Optional Header (4-byte signature + 20-byte COFF header + 16 bytes into the Optional Header). The entry point is `ImageBase + AddressOfEntryPoint`.

The correct way to reach the image is to ask the OS for its load address and read fields through properly typed pointers:

```c
#include <stdint.h>
#include <stdio.h>
#include <windows.h>

int main(void)
{
    /* ASLR moves the image base; never hard-code 0x00400000. */
    uintptr_t base = (uintptr_t)GetModuleHandle(NULL);

    uint16_t mz = *(const uint16_t *)(base + 0x00);
    if (mz != 0x5A4D)            /* "MZ" */
        return 1;

    uint32_t peOff = *(const uint32_t *)(base + 0x3C);  /* e_lfanew */
    uintptr_t pe = base + peOff;
    if ((*(const uint32_t *)pe & 0xFFFFu) != 0x4550u)   /* "PE\0\0" */
        return 1;

    uint32_t entryRva = *(const uint32_t *)(pe + 40);   /* AddressOfEntryPoint */
    printf("Image base: 0x%p\n", (void *)base);
    printf("Entry RVA:  0x%08x\n", entryRva);
    printf("Entry point: 0x%p\n", (void *)(base + entryRva));
    return 0;
}
```

The `0x00400002` exercise also contradicts its own comment: the comment describes taking the high 16 bits from `0x00400000` and the low 16 bits from `0x00400004`, but the code reads a single unaligned 32-bit word at `0x00400002`. Both the description and the array-indexing "implementation" should be discarded in favor of typed reads at known, aligned offsets. Prefer the Win32 `IMAGE_DOS_HEADER` / `IMAGE_NT_HEADERS` structures for real work.

### Shuffle, selection sort, and binary search over 54 cards

Three routines operate on `int nArray[54]` initialized to `1..54`:

- **Shuffle**: the original used `rand() % 54`, hard-coding the length instead of `nLen`. Use a Fisher-Yates shuffle bounded by `nLen`, and note that `%` on `rand()` introduces modulo bias when `RAND_MAX + 1` is not a multiple of `nLen`.
- **Selection sort**: unchanged in idea — repeatedly find the smallest element in the unsorted tail and swap it into place.
- **Binary search**: the original recursive version had no base case for an exhausted range (`nStart > nEnd`), so searching for a value inside the bounds but absent from the array recursed forever; it also computed `mid` as `(nStart + nEnd) / 2` (overflow-prone) and hardcoded `Length`. An iterative version avoids all three:

```c
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define LENGTH 54

void InitArray(int a[], int len)
{
    for (int i = 0; i < len; i++)
        a[i] = i + 1;
}

void ShuffleArray(int a[], int len)
{
    for (int i = len - 1; i > 0; i--) {
        int j = rand() % (i + 1);
        int tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
    }
}

void SelectOrder(int a[], int len)
{
    for (int i = 0; i < len - 1; i++) {
        int pos = i;
        for (int j = i + 1; j < len; j++)
            if (a[j] < a[pos])
                pos = j;
        int tmp = a[i];
        a[i] = a[pos];
        a[pos] = tmp;
    }
}

/* Requires a[] sorted ascending. Returns index, or -1 if absent. */
int SearchElementIndex(const int a[], int len, int target)
{
    int lo = 0, hi = len - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;   /* avoids lo + hi overflow */
        if (a[mid] == target)
            return mid;
        if (a[mid] < target)
            lo = mid + 1;
        else
            hi = mid - 1;
    }
    return -1;
}

void ShowArray(const int a[], int len)
{
    for (int i = 0; i < len; i++) {
        if (i % 9 == 0)
            putchar('\n');
        printf("%4d", a[i]);
    }
    putchar('\n');
}

int main(void)
{
    int a[LENGTH];
    srand((unsigned)time(NULL));

    InitArray(a, LENGTH);
    ShuffleArray(a, LENGTH);
    printf("After shuffle:\n");
    ShowArray(a, LENGTH);

    SelectOrder(a, LENGTH);
    printf("\nAfter selection sort:\n");
    ShowArray(a, LENGTH);

    printf("\nIndex of 30:  %d\n", SearchElementIndex(a, LENGTH, 30));
    printf("Index of -20: %d\n", SearchElementIndex(a, LENGTH, -20));
    return 0;
}
```

The original `main` only searched for `-20`, which the out-of-range guard rejected before binary search ever ran. Searching for `30` exercises the actual lookup, and `-20` verifies the not-found path.

### A 5x5 magic square (Siamese method)

Start in the middle of the bottom row `(4, 2)` with `1`, then step down one row and left one column for each next number, wrapping at the edges. If the target cell is already filled, step down two rows and right one column from the current cell instead. The result has every row, every column, and both diagonals summing to `65`:

```c
#include <stdio.h>

#define N 5

int main(void)
{
    int a[N][N] = {0};
    int row = N - 1, col = N / 2;
    int value = 1;

    a[row][col] = value++;
    while (value <= N * N) {
        row++;
        col--;

        if (row > N - 1 && col < 0) { row -= 2; col += 1; }
        else if (row > N - 1)       { row = 0; }
        else if (col < 0)           { col = N - 1; }

        if (row <= N - 1 && col >= 0 && a[row][col] > 0) {
            row -= 2;
            col += 1;
        }
        a[row][col] = value++;
    }

    for (int i = 0; i < N; i++) {
        for (int j = 0; j < N; j++)
            printf("%3d", a[i][j]);
        putchar('\n');
    }
    return 0;
}
```

The original broke out of `while (1)` when `nFillValue == 25` and then patched the single remaining zero with `25`; looping while `value <= N * N` fills the last cell inside the same loop and removes that special case.
