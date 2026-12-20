---
title: "C Heap Allocation: malloc, calloc, realloc, and free"
description: "How the four allocation functions differ, why realloc needs a temporary pointer, and how to fix the worksheet's student-record program."
slug: c-heap-allocation-and-dynamic-memory
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T14:31:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Bits, Heap, and Files"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/T6z4wuSHriH025kREPZcpfU6nlt"
    accessed: "2026-12-17"
corrections: []
---

Automatic and static objects have lifetimes fixed by their scope or by the program. The heap lets a program decide at run time how many objects it needs and release them when it is done. The notes list the four functions and show a `Point` example; this article makes the ownership rules explicit and fixes the attached exercise. Bit operations and file I/O are in the companion articles.

## The four functions

- `malloc(size)` allocates `size` bytes and leaves their values indeterminate.
- `calloc(count, size)` allocates space for `count` objects of `size` bytes and sets every byte to zero.
- `realloc(ptr, new_size)` resizes the block pointed to by `ptr`, preserving the overlap with the old contents, and returns the new address. It may move the block.
- `free(ptr)` releases a block obtained from one of the first three functions. Passing any other pointer is undefined behaviour.

All three allocation functions return `NULL` when the request cannot be satisfied. `free(NULL)` is a no-op.

The notes write the names with capital letters — `Malloc`, `Calloc`, `Realloc`, `Free` — but the C library names are lowercase. The typedef in the example is fine:

```c
typedef struct tagPoint { int nRow; int nCol; } Point;
```

`Point *pPoint = malloc(sizeof(Point) * nCount);` allocates space for 100 `Point` objects. On MSVC 14.39, `sizeof(Point)` is 8, so the request is 800 bytes. Use `sizeof *pPoint` instead of `sizeof(Point)` when the pointer type might change: it stays correct without editing the second occurrence of the type.

## Always check the result

```c
Point *pPoint = malloc(sizeof *pPoint * nCount);
if (pPoint == NULL) {
    fprintf(stderr, "allocation failed\n");
    return 1;
}
```

The notes do check `pPoint` after `malloc` and `pPoint1` after `calloc`, which is right. The loop that follows uses subscripting `pPoint[i]`, valid because the allocation holds an array-like sequence of `Point` objects.

One missing declaration matters: the notes use `nCnt` in `memcpy(p2, pPoint, nCnt * sizeof(Point))` and in the print loop, but the earlier variable is named `nCount`. That code does not compile as written. Use one name consistently.

## realloc needs a temporary pointer

The notes show `Point *p2 = realloc(pPoint, nCntNew);` and then keep using `pPoint`. If `realloc` succeeds it may have freed the old block, so `pPoint` is dangling. If it fails it returns `NULL`, and overwriting `pPoint` with that result loses the only pointer to the original block:

```c
Point *tmp = realloc(pPoint, new_count * sizeof *pPoint);
if (tmp == NULL) {
    free(pPoint);           /* or keep using the old block */
    return 1;
}
pPoint = tmp;
```

`realloc(ptr, 0)` is implementation-defined: it may return `NULL` or a unique pointer that must still be freed. Do not use it as a free.

The notes' `nCntNew = sizeof(Point) * 1000;` is a byte count, which is the correct second argument to `realloc`. Naming it `nCntNew` suggests a count of elements; call it `new_size_bytes` to avoid confusion with the loop bound.

## Zeroing and cleanup

`calloc(nCount, sizeof(Point))` returns memory with all bytes zero, so `nRow` and `nCol` start at 0 before the loop writes them. `malloc` would leave them indeterminate. Choosing `calloc` when zero is the intended initial value removes a whole class of "read before write" bugs.

Every successful allocation needs exactly one `free`. The notes free `p2` and `pPoint1`, which is correct. In a function with early returns, free before each return or use a single cleanup path. Do not free a pointer twice and do not use it after freeing; set it to `NULL` if the same variable stays in scope.

## Worksheet program 30: students on the heap

The prompt asks for `N` students with name, sex, and age. The struct uses `char cSex[4]`, which can hold a short string and its terminator. The posted implementation is entirely commented out, and the parts that are uncommented have two problems:

```c
int nStuCount = 100;
Student *pStu = calloc(nStuCount, sizeof(Student));
for (int i = 0; i < 3; i++) {
    scanf("%s%s%d", pStu[i].cName, pStu[i].cSex, &pStu[i].nAge);
}
```

- The allocation reserves 100 students but the loops use 3. The count must drive both the allocation and the loops.
- `scanf("%s", ...)` has no width. `cName` is `char[64]` and `cSex` is `char[4]`; use `%63s` and `%3s` and check that `scanf` returns 3.

A corrected shape is:

```c
size_t n = 0;
printf("how many students? ");
if (scanf("%zu", &n) != 1 || n == 0) return 1;

Student *pStu = calloc(n, sizeof *pStu);
if (pStu == NULL) return 1;

for (size_t i = 0; i < n; i++) {
    if (scanf("%63s %3s %d", pStu[i].cName, pStu[i].cSex,
              &pStu[i].nAge) != 3) {
        free(pStu);
        return 1;
    }
}

for (size_t i = 0; i < n; i++)
    printf("name=%s sex=%s age=%d\n",
           pStu[i].cName, pStu[i].cSex, pStu[i].nAge);

free(pStu);
```

Note that `calloc` gives every element zeroed memory, so unused bytes in a short name read as empty strings.

## Checklist

- Use lowercase `malloc`, `calloc`, `realloc`, and `free`.
- Check the return value of every allocation.
- Size the allocation with `sizeof *pointer`, not a repeated type name.
- Keep the old pointer until `realloc` succeeds.
- Free exactly once on every path after a successful allocation.
- Bound every `%s` conversion to one less than the destination size.
