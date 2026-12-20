---
title: "C Arrays: Layout, Passing, and the Bubble Sort"
description: "How C arrays are sized and initialised, why sizeof and assignment fail across a call, how two-dimensional arrays are laid out, and a checked bubble sort."
slug: c-arrays-layout-passing-and-bubble-sort
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T17:33:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Arrays"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/BtpnwZrLuipyV7kSU69cjEXMnSb"
    accessed: "2026-12-17"
corrections: []
---

An array is a fixed number of elements of one type, stored one after another in memory. That one sentence carries the rules that follow. The count is fixed when the array is declared, so it is part of the type and not of the value. The elements are contiguous, so indexing is address arithmetic. And an array name is not a variable holding the whole array: in most expressions it turns into a pointer to its first element. Most array bugs in C come from forgetting the third point.

## What an array is, and what it is not

The declaration has a type, a name, and a length:

```
type name[length];
```

The notes state the limits as a list. Each one follows from the definition:

- **The length is fixed.** The number of elements is part of the array's type and cannot change at run time. The notes say the length must be a constant, and in C89 that is the rule. C99 added variable-length arrays, whose length may be computed at run time; C11 made them optional and C23 made them mandatory again. MSVC has never implemented them, so in this series a length is a constant expression or a macro such as `#define COUNT 10`.
- **An array cannot be assigned as a whole.** `b = a;` does not compile when `a` and `b` are arrays. The name is converted to a pointer to the first element, and that pointer value is not an assignable lvalue.
- **Arrays cannot be compared as a whole.** `a == b` compiles and compares the two addresses, which are different for two distinct arrays. It does not compare elements, and MSVC accepts it without a warning.
- **An array cannot be read or printed as a whole.** `scanf("%d", a)` and `printf("%d", a)` do not mean what they look like. Input and output are loops over the elements, or a library call that takes a pointer and a count.

The remedy for the last three is the same: a loop, or a function that takes the array and its length and does the loop for you. The rest of this article shows how the length gets there, because that is the part the type system does not do for you.

## One-dimensional arrays

### Declaration, length, and size

The general form adds an optional initialiser:

```
type name[length] = { initialiser-list };
```

- An **element** is one stored value. `int iArray[10];` declares ten elements of type `int`.
- The **index** of an element is its position counted from zero. The first element is `iArray[0]`, the second `iArray[1]`, and the last is `iArray[9]`. The notes say the index of the n-th element is n; they mean the position counted from zero, so an element in human counting position n has index n - 1.
- The **length** is the number of elements. It may be left out when there is an initialiser, and the compiler counts the initialisers. `int iArray[] = {1, 2, 3};` declares three elements.
- The **total size** is the length times the size of one element, in bytes. The `sizeof` operator gives it, with the type `size_t`.

```c
int iArray[10];                          /* ten elements, values indeterminate */
int iArray3[3] = {0};                    /* all three elements are 0 */
int iArray10[10] = {1};                  /* first element 1, the other nine 0 */
int iArrayPart[10] = {1, 3};             /* 1, 3, then eight zeros */
int iArrayAll[3] = {1, 2, 4};            /* exactly three initialisers */
int iArrayAuto[] = {1, 2, 3};            /* length 3, counted by the compiler */
iArray[0] = 1;                           /* assign to one element */
size_t iSize = sizeof iArray;            /* 40 on MSVC: 10 * sizeof(int) */
size_t iCount = sizeof iArray / sizeof iArray[0];   /* 10 */
```

`sizeof` works on a type or on an expression. `sizeof iArray` and `sizeof(iArray)` are the same; the parentheses are required around a type name such as `sizeof(int)`. On MSVC, where `sizeof(int)` is 4, `sizeof iArray` is 40 and `sizeof iArray / sizeof iArray[0]` is 10. Dividing the total size by one element's size is the portable way to recover the element count, because it does not assume a particular `int` width.

A missing initialiser is not always zero. An array declared with no initialiser at block scope, like `int iArray[10];` above, has indeterminate values; reading an element before writing it is undefined behavior. Zero-filling applies when an initialiser list is present and shorter than the array: the remaining elements are set to zero. `{0}` is the shortest way to write "all zero", and it works for any element type, including pointers and structs. An array with static storage duration, declared at file scope or with `static`, is zero-filled when it has no initialiser.

The notes list a rule that the total size should not exceed some bound "M". No such constant exists in C. The real limit is the size of the stack frame for an automatic array: MSVC's default stack is 1 MB, so a local array of a few hundred kilobytes is already risky, and a megabyte-sized array should be `static` or allocated on the heap. The C standard requires an implementation to accept objects of at least 65,535 bytes.

The declaration list in the notes has a second problem: all the examples reuse the name `iArray`, first as a ten-element array and then as a three-element array, and `iASize` is declared twice. Each line is valid on its own; the file as a whole does not compile. The block above gives each declaration its own name.

### Access and bounds

`iArray[i]` reads or writes the element at index `i`. The brackets are the subscript operator: `iArray[i]` is defined as `*(iArray + i)`, which is why the index may be any integer expression and why `iArray[10]` is an address computation with no bounds check attached.

The valid indices of an array of length `n` are `0` through `n - 1`. Accessing any other index is **out of bounds**. Reading past the end returns whatever is stored there, or crashes; writing past the end overwrites another variable, a saved return address, or padding, and the program may appear to work until something unrelated breaks. The compiler does not have to diagnose it, and with optimization it may assume it never happens. The notes' advice to stay away from out-of-bounds access is the whole rule; there is no recovery once it has happened.

MSVC ships an AddressSanitizer that can catch some of these mistakes. Built with `/fsanitize=address` (MSVC and the IDE support it since Visual Studio 2019 version 16.9), the program checks each access, and an out-of-bounds read or write aborts with a report naming the variable and the line. Enable it in a debug configuration while learning; a clean run under the sanitizer is evidence, and a program that merely fails to crash is not.

### Arrays as parameters: the pointer that arrives

A function that takes an array writes the parameter with empty brackets, `int iArray[]`, or with a length, `int iArray[10]`. The notes recommend the empty form, and that is right, because the length in the brackets is ignored:

```c
void GetArray(int iArray[]) { /* ... */ }
void GetArray(int iArray[10]) { /* ... */ }   /* same function type */
void GetArray(int iArray[], int iLength) { /* ... */ }
```

The first two lines declare the same function, so the second is not a second overload; together they would be a redefinition. In a parameter list, `int iArray[]` and `int iArray[10]` both mean `int *iArray`, a pointer to the first element. The array is not copied. Two consequences follow:

- **`sizeof` inside the function measures the pointer.** `sizeof iArray` is 8 on a 64-bit build, the size of an `int *`, not the size of the caller's array. The notes say the size "is no longer the original array's size" and that the length must be passed as an extra parameter. Both are correct. A function that needs the count takes it as a second parameter, as `GetArray(int iArray[], int iLength)` does.
- **Changes to elements are visible to the caller.** The pointer refers to the caller's storage, so `iArray[0] = 5;` inside the function changes the caller's first element. Passing an array is passing a pointer, and the pointer is copied by value while the elements are shared. That is what the notes mean by saying passing an array "affects the outside array". It is also the reason sorting and input functions can work on the caller's data at all.

```c
void SwapFirstTwo(int a[])
{
    int t = a[0];
    a[0] = a[1];
    a[1] = t;
}

int main(void)
{
    int arr[5] = {1, 2, 3, 4, 5};
    SwapFirstTwo(arr);   /* arr is now {2, 1, 3, 4, 5} */
    return 0;
}
```

A function that only reads its array should say so. `void Print(const int a[], int n)` promises the caller that the elements will not be modified, and the compiler enforces the promise inside the function. It is the same pointer, with the elements read-only through it.

### Strings are arrays with a terminator

A string literal such as `"hello"` is an array of six `char`: the five letters and a terminating null character `'\0'`. `char s[] = "hello";` declares an array of six, not five, and `sizeof s` is 6. A buffer of `char name[20]` therefore holds at most 19 characters of text. `char a[] = "hello";` is an initialisation, not an assignment: the literal fills the array in the declaration. After the declaration, `a = "hello";` is rejected for the same reason as `nArray2 = {1, 2, 3, 4, 5}` below.

## Two-dimensional arrays

`int m[3][4];` is an array of three elements, each of which is an array of four `int`. The outer length is the number of rows, the inner length the number of columns. It is not a special two-dimensional object; it is nesting.

- **Declaration.** `type name[rows][cols]`. The initialiser may nest braces by row, `{{1, 2, 3}, {4, 5, 6}}`, or be a flat list, `{1, 2, 3, 4, 5, 6}`, which fills row 0 first and then row 1.
- **Access.** `m[r][c]` is the element in row `r`, column `c`. `m[r]` is the whole row, an array of `cols` `int`, and it can be passed to any function that expects `int[]`.
- **Partial initialisation.** Rows and elements not listed are zero. `int m[2][3] = {{1, 2}, {4, 5}};` gives `1 2 0 / 4 5 0`.
- **The row count may be omitted, the column count may not.** In `int m[][3] = {1, 2, 3, 4, 5, 6};` the compiler counts two rows. `int m[][] = ...` is an error, because the compiler cannot know where one row ends and the next begins.

```c
int m[3][4];                             /* 12 ints, values indeterminate */
int flat[2][3] = {1, 2, 3, 4, 5, 6};     /* row 0: 1 2 3, row 1: 4 5 6 */
int rows[][3] = {1, 2, 3, 4, 5, 6};      /* two rows, counted by the compiler */
int full[2][3] = {{1, 2, 3}, {4, 5, 6}}; /* the same as flat */
int part[2][3] = {{1, 2}, {4, 5}};       /* row 0: 1 2 0, row 1: 4 5 0 */
m[0][0] = 1;                             /* element in row 0, column 0 */
```

The notes' example `int Array[2][2] = {1,2,3,4};` is correct; a flat list fills the rows in order. Their access example sets `Array[0][0]` to `1` and then to `2`, so only the second value survives; each assignment overwrites the element.

The memory layout is flat. `m` is `rows * cols` elements in row-major order: all of row 0, then all of row 1, and so on, with no padding between rows. On MSVC `sizeof m` is 48, `sizeof m[0]` is 12, and `sizeof m[0][0]` is 4. The element `m[r][c]` is at offset `(r * cols + c) * sizeof(int)` from the start of `m`.

### Passing a two-dimensional array

A parameter written `int m[][3]` means "pointer to an array of three `int`", that is, `int (*m)[3]`. The column count is part of the pointer type, so the function needs it to compute `m[r][c]`, and it must match the caller's array. The row count can be left out and passed separately. The function must be defined before it is called, or declared above the call, because the call below relies on the compiler knowing the prototype:

```c
int SumRows(int m[][3], int rows)
{
    int sum = 0;
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < 3; c++)
            sum += m[r][c];
    return sum;
}

int SumOneRow(const int row[], int cols)
{
    int sum = 0;
    for (int c = 0; c < cols; c++)
        sum += row[c];
    return sum;
}

/* with int a[2][3] = {{1, 2, 3}, {4, 5, 6}}; */
/* SumRows(a, 2) is 21; SumOneRow(a[1], 3) is 15 */
```

The notes write the parameter as `array_name[][index]`; the second bracket holds the column count, which is the inner length. `int m[2][3]` as a parameter compiles, and the 2 is ignored, but it misleads the reader into thinking the function checks the row count. Use `int m[][3]` and pass `rows`. A function that needs to work with any column count should take a pointer to the first element and both dimensions, or a variable-length array parameter `int m[rows][cols]`, which MSVC does not support. The companion article on array exercises applies these forms to a matrix transpose, to maximum and minimum searches, and to row and column averages.

## The bubble sort, checked

The notes' bubble sort is the standard adjacent-comparison sort, with one typo that stops it from compiling:

```c
void ArraySort(int iArr[], int iLength)
{
    for (int i = 0; i < iLength; i++)
    {
        for (int j = 0; j < iLength - i - 1; j++)
        {
            if (iArr[j] > iArr[j + 1])
            {
                int nTmp = iArr[j];
                iArr[j] = iArr[j + 1];     /* the notes write anCards[j] here */
                iArr[j + 1] = nTmp;
            }
        }
    }
}
```

The notes' line `anCards[j] = iArr[j + 1];` refers to a name that does not exist; it is a leftover from another example, and the compiler reports it as an undeclared identifier. With `iArr[j]` in its place the sort is correct for every input, including arrays of one or zero elements. Three things about it are worth knowing:

- **It sorts in place.** The array is the caller's, reached through the pointer, so no return value is needed. The caller passes the count: `ArraySort(arr, 10);`.
- **The inner bound shrinks by one per pass.** After pass `i`, the largest `i + 1` elements are in their final positions at the end, so the next pass does not need to look at them. The `- 1` keeps `j + 1` inside the array.
- **The cost is fixed and quadratic.** For `n` elements it makes `n * (n - 1) / 2` comparisons whether or not the array is already sorted: 45 for ten elements, 10 for five. Equal elements are never swapped, so the sort is stable: elements that compare equal keep their relative order. The outer loop could stop at `iLength - 1`; the final pass compares nothing.

The descending version used by the worksheet changes one character: the comparison becomes `iArr[j] < iArr[j + 1]`, so larger values move toward the front.

The version below adds an early exit. If a pass makes no swap, the array is already sorted and the remaining passes can be skipped:

```c
void ArraySort(int iArr[], int iLength)
{
    for (int i = 0; i < iLength - 1; i++)
    {
        int swapped = 0;
        for (int j = 0; j < iLength - i - 1; j++)
        {
            if (iArr[j] > iArr[j + 1])
            {
                int nTmp = iArr[j];
                iArr[j] = iArr[j + 1];
                iArr[j + 1] = nTmp;
                swapped = 1;
            }
        }
        if (!swapped)
            break;
    }
}
```

On an already sorted ten-element array the plain version makes 45 comparisons and the flagged version makes 9. On the reverse-sorted array both make 45. Bubble sort is `O(n^2)` in the worst case and in the average case; `qsort` in `<stdlib.h>` is the library's general-purpose sort and should be used for real data. The bubble sort is worth writing once because it shows the array being modified through a pointer, with no copy and no return value.
## Why `nArray = {1, 2, 3, 4, 5}` is rejected

The notes show a brace-enclosed list assigned to an array after its declaration and call it an error, with the explanation that the name is a constant pointer that cannot be assigned. The error is real; the explanation is worth restating precisely.

```c
int nArray[5] = {1, 2, 3, 4, 5};   /* initialisation: allowed */
int nArray2[5];
nArray2 = {1, 2, 3, 4, 5};          /* error: assignment to an expression of array type */
```

A brace-enclosed list is an **initialiser**, and an initialiser may only appear in a declaration. It is not an expression and has no type or value of its own; `nArray2 = {1, 2, 3, 4, 5}` fails because the right side is not an expression that can be assigned. Even a valid expression cannot help: `nArray2 = nArray;` fails too, because an array name is converted to a pointer to its first element, and that pointer is not an assignable lvalue. The name is not a `const` pointer variable; it is not a pointer object at all. It only becomes one when used in an expression. To fill an array after its declaration, assign element by element in a loop, or copy with `memcpy(nArray2, nArray, sizeof nArray)` when the element types match.

## Literals and default types

The notes add that an integer constant such as `5` has type `int` and a floating constant such as `1.5` has type `double`. That is the default. Two qualifications matter once constants get large or are passed to `printf`.

A decimal integer literal with no suffix has the first type in the list `int`, `long int`, `long long int` that can represent its value. On MSVC, `long int` is 32 bits like `int`, so `2147483647` is an `int`, `2147483648` is a `long int`, and `9223372036854775807` is a `long long int`. C99 also lets an unsuffixed decimal constant have an extended integer type when no standard type fits. The standard's minimum range for `long long int` is 63 value bits, so `9223372036854775807` is always representable, while `9223372036854775808` and larger need `unsigned long long` or a suffix. GCC and Clang with C99 or later give such a constant an unsigned 64-bit type; MSVC gives `9223372036854775808` the type `unsigned long long`, and `2147483648` the type `unsigned long`. The compiler decides, and the choice differs between compilers, so add `LL` or `ULL` when the type of a large constant matters.

A hexadecimal literal such as `0xFFFFFFFF` is different: it may take an unsigned type, so it has type `unsigned int` and its value is 4294967295, not -1. Passing it to `%d` is a type mismatch, undefined behavior; `%u` is the correct conversion, and `%d` prints `-1` only by accident of the bit pattern.

Floating literals are `double` unless suffixed with `f` for `float` or `l` for `long double`. `3.14f` is a `float`, `3.14` is a `double`. This matters for arrays: `float a[10]; a[0] = 3.14;` rounds the `double` constant to `float` on assignment, while `a[0] = 3.14f;` stores the `float` constant directly. The earlier article on integer types and truncation covers the conversion rules in detail.

## Check the array at its boundary

- Pass the length with every array parameter, and compute it at the declaration with `sizeof arr / sizeof arr[0]`, never inside the function.
- Remember that a parameter `int a[10]` is a pointer and does not check the count; write `int a[]` and take `int n` separately.
- Initialise local arrays. `{0}` sets every element to zero; no initialiser leaves every element indeterminate.
- Keep indices in `[0, n - 1]`. Enable AddressSanitizer in debug builds to catch the ones that slip through.
- For a two-dimensional array parameter, the column count is part of the type: `int m[][3]` with the row count as a second parameter.
- An initialiser list belongs in a declaration only. After the declaration, fill or copy element by element.
