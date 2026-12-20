---
title: "C Pointers: Addresses, Types, and Arithmetic"
description: "What a pointer value is, why its type controls arithmetic and dereferencing, how arrays decay to pointers, and which null, wild, and dangling states are unsafe."
slug: c-pointers-addresses-types-and-arithmetic
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:39:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Pointers"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/N5P3wFW0WiMFL8kI5wtc0qcmnn8"
    accessed: "2026-12-17"
corrections: []
---

A pointer value is an address plus a type. The address says where an object starts; the type says how many bytes to read and how to interpret them. The notes get that idea across, but two of their examples describe an array name as a "pointer constant" with "no storage", and a whiteboard draws a 32-bit address space as though it were universal. This article corrects both and sets out the rules the attached exercises rely on. The worksheet itself is covered in the companion article on pointer exercises.

## An address is a byte number

The notes define an address as the number of a byte of memory, starting at zero, with consecutive numbers for consecutive bytes. The embedded whiteboard makes this concrete: addresses from `0x00000000` to `0xFFFFFFFF`, one byte per address, `2^32` locations — 4 GiB. That is a 32-bit address space.

It is an illustration, not a fact about every machine. On the 64-bit MSVC build used for this article, `sizeof(int *)` is 8, while `sizeof(int)` is 4. A 32-bit build has a 4-byte pointer and roughly the address range drawn on the whiteboard. The size of a pointer depends on the target, not on the type it points to: `int *`, `char *`, and `double *` all have the same size on one platform.

Addresses in a running program are virtual addresses supplied by the operating system. The numbering is real from the program's point of view, but the program does not own the whole range, and address `0` is normally unmapped.

## A pointer is an address with a type

```c
int nAge = 100;
int *pAge = &nAge;
int nAge1 = *pAge;   /* 100 */
*pAge = 200;         /* nAge is now 200 */
```

`&nAge` produces the address of `nAge`. `pAge` is an object that stores that address. `*pAge` is the object at that address, interpreted as an `int`; it is an lvalue, so assigning to it changes `nAge`. Reading `*pAge` when `pAge` does not point to a valid `int` object is undefined behaviour.

The type matters in three places:

1. **Dereferencing** reads `sizeof(int)` bytes and interprets them as an `int`. Reading the same bytes through a `float *` produces a different value; except for a few allowed cases such as `char *`, doing so violates the strict-aliasing rules.
2. **Arithmetic** scales by the pointed-to type, described below.
3. **Assignment** checks compatibility. C allows implicit conversion between `void *` and an object pointer type, but converting between unrelated object pointer types requires a cast and may still produce a misaligned or wrongly typed pointer.

The notes' two declarations, `int *p = &a;` and `int *p1; p1 = &a;`, are both valid. The first is better: an uninitialised pointer has an indeterminate value, and a later mistake can dereference it before the assignment.

## Pointer arithmetic scales by the type

`p + n` advances `p` by `n` objects of the pointed-to type, not by `n` bytes. For an `int *` on this build:

```c
int a[5] = {1,2,3,4,5};
int *p = a;
(char *)(p + 1) - (char *)p   /* 4 */
(p + 4) - p                   /* 4, not 16 */
```

The first expression cancels the scaling by casting both pointers to `char *`, so the result is the byte difference 4. The second is a pointer difference in elements, with type `ptrdiff_t`. In a test build `sizeof(int *)` printed 8 and `sizeof(int)` printed 4, matching the scaling.

The rules the notes state need one qualification: addition and subtraction are defined when the result stays in the same array object, or at the one-past-the-end position. Advancing a pointer that does not point into an array, or going before the first element or more than one past the last, is undefined behaviour even if the arithmetic "works" on your machine.

`*(p + i)` and `p[i]` are the same expression by definition; the notes use both forms in the examples. C does not check the index. The examples `pa++`, `pa += 2`, and `pa--` are all fine while `pa` stays inside the array.

## Null, wild, and dangling

The notes call a pointer set to `0` or `NULL` a null pointer and say it "cannot be accessed". The useful version of that rule is:

- `0` and `(void *)0` are **null pointer constants**. Converting one to a pointer type gives a null pointer, which compares unequal to any pointer to a real object or function.
- `NULL` is a macro defined by several standard headers; it expands to a null pointer constant. It is not required to be the integer `0` in every implementation.
- Dereferencing a null pointer is undefined behaviour. On a typical desktop operating system it produces an access violation, but the standard promises nothing about the failure mode.
- The all-bits-zero representation is common, including on MSVC, but the C standard does not require a null pointer to have that representation.

A **wild pointer** is one whose value is indeterminate, usually because it was never initialised. A **dangling pointer** is different: it once held a valid address, and the object has since ceased to exist — a local variable went out of scope, or `free` released the storage. Dangling pointers are the harder bug, because the stored address still looks reasonable. Set a pointer to `NULL` after freeing what it points to.

**Type mismatch** means the pointer's type does not describe the object at that address. Besides producing wrong values, it can violate alignment requirements and the aliasing rules. `char *` is the standard exception that may inspect the bytes of any object. Use a cast deliberately and only when you know the underlying representation.

Initialising every pointer at declaration is a good habit, but `NULL` is an initial value, not a permission to use it. Check before dereferencing:

```c
int *p = NULL;
if (p != NULL) {
    printf("%d\n", *p);
}
```

## Arrays and pointers are not the same kind of object

The notes say that the array name is a pointer constant whose value cannot change and that it has no storage to assign to. That is wrong in a way that matters.

An array object occupies `sizeof array` bytes and contains its elements. There is no separate pointer object inside it. In most expressions, the array name is converted to a pointer to its first element; that converted value can be copied into a pointer variable. The conversion does not happen when the array is the operand of `sizeof` or unary `&`, or when a string literal initialises a character array.

```c
int nArray[] = {1,2,32,3,4,5,56,6,7,8,89,9};
int *pA = nArray;
int n1 = nArray[0];      /* 1 */
int n2 = pA[0];          /* 1 */
int n3 = *(nArray + 2);  /* 32 */
int n4 = *(pA + 2);      /* 32 */
pA[0] = 100;             /* writes nArray[0] */
*(nArray + 2) = 300;     /* writes nArray[2] */
```

`pA` is a variable: it occupies pointer-sized storage and can be reassigned. `nArray` is the array object: it cannot be assigned to, because arrays are not modifiable lvalues. Saying "no storage" is the opposite of the truth — the array is all storage.

One line in the notes ends with a full-width semicolon, `pA [0] = 100；`. C requires the ASCII `;`. The full-width character is not a token separator and the line will not compile.

## Passing pointers to functions

A pointer parameter is passed by value: the function receives a copy of the address. The copy cannot change the caller's pointer variable, but dereferencing it changes the caller's object.

```c
void ChangeValue(int *pn)
{
    *pn = 200;
}
```

Call `ChangeValue(&nAge)` and `nAge` becomes 200. Assigning `pn = &other;` inside the function would only move the local copy.

The notes' length function uses pointer arithmetic correctly:

```c
int MyStrLen(char *sz)
{
    char *szEnd = sz;
    while (*(szEnd++) != '\0');
    return szEnd - sz - 1;
}
```

After the loop, `szEnd` points one past the terminator, so the difference minus one is the string length. A test run returned 11 for `"hello world"`, matching `strlen`. Two improvements belong in production code: take a `const char *` because the function does not modify the string, and return `size_t` because that is what `strlen` returns and what pointer differences convert to.

## Check before you dereference

- Does the pointer point to a live object of the promised type?
- Is every address in a pointer arithmetic result inside the same array, or one past its end?
- Was the pointer initialised, and was it set to `NULL` after a `free`?
- Are you using `*` on a pointer and `&` on an object, not the other way round?
- Did you write ASCII `;` and `*` rather than full-width punctuation?
- Is the array name being treated as an array, not as a pointer object?
