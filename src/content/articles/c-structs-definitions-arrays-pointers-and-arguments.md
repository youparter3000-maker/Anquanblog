---
title: "C Structs: Definitions, Arrays, Pointers, and Function Arguments"
description: "How struct objects are declared and initialised, how arrays and pointers to structs behave, and what changes when a struct is passed by value or by pointer."
slug: c-structs-definitions-arrays-pointers-and-arguments
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:49:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Composite Data Types"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/WQmmw4v1NigwofkMMpOc62m2nAb"
    accessed: "2026-12-17"
corrections: []
---

A struct groups values of different types into one object that can be assigned, copied, and passed as a unit. Most of the notes' struct examples are correct; the failures are a full-width semicolon, an attempt to assign a string to an array member, and a search function that returns a pointer one past the end when it finds nothing. This article covers structs and the six struct exercises in the attachment. Type aliases, unions, and enums are in the companion article on compound data types.

## Defining a struct type

```c
struct Product {
    char cName[10];
    int nPrice;
    char cColor[20];
};

struct Product product1;
struct Product product2;
```

A definition at file scope usually lives in a header so that every source file sees the same layout. The declaration ends with an ASCII semicolon, `;`. The notes' template uses a full-width `；` after `}`, which is not a C token and will not compile.

Three forms are worth separating:

1. **Definition plus separate variables**, as above. The tag `Product` can be used again in any file that includes the definition.
2. **Definition that also declares variables**: `struct Product { ... } product1, product2;`. The tag is still available.
3. **Anonymous struct with variables**: `struct { ... } product1, product2;`. There is no tag, so no further variables of that exact type can be declared later. Anonymous structs are useful only when the type is truly local to one place.

A member may be another struct object, but it cannot be the same struct by value — that would require infinite storage. A **pointer to the same struct** is fine and is how linked lists and trees are built:

```c
struct Node {
    int value;
    struct Node *next;
};
```

## Initialising and assigning

```c
struct Product {
    char cName[10];
    int nPrice;
    char cColor[20];
    struct Date createDate;
};

struct Product p1 = {"tire", 500, "black", {2007, 5, 18}};
```

A brace list initialises members in declaration order. Any member not explicitly initialised is zero-initialised, so `{"tire", 100, "black"}` leaves `createDate` as `{0, 0, 0}`. For strings in a `char` array, remember that the bytes plus the terminator must fit: a name such as `naïve` is 6 UTF-8 bytes and needs 7 bytes in `cName[10]`.

The notes then write:

```c
product1.cName = "dasdas";   /* rejected */
```

`cName` is an array, and arrays are not modifiable lvalues. MSVC reports `C2106: '=': left operand must be lvalue`. Either initialise the struct with a brace list or copy into the array with `snprintf` or `strcpy_s`/`strncpy` plus an explicit terminator. The integer member assignment `product1.nPrice = 1000;` is fine.

Whole struct objects can be assigned to one another: `product2 = product1;` copies every member. That is the "overall operation" the notes describe, and it is why a struct parameter can be passed by value.

## Arrays of structs

All three forms in the notes declare an array of five `Product` objects:

```c
struct Product { ... } proArray[5];          /* tag + array */
struct Product proArray1[5];                 /* by tag */
struct { ... } proArray[5];                  /* anonymous type + array */
```

The same brace-list rules apply. A partially initialised array leaves the remaining elements zeroed:

```c
struct Product proArray[5] = {
    {"tire", 100, "black"},
    {"screw", 100, "white"},
    {"screw1", 100, "black"}
};
```

Elements 3 and 4 are all-zero objects. `sizeof proArray` is five times the size of one struct, including any padding between members. Do not assume `sizeof(struct Product)` equals the sum of the member sizes; alignment inserts padding.

## Pointers to structs

```c
struct Product *pProduct = &product1;
printf("%s\n", (*pProduct).cName);
printf("%s\n", pProduct->cName);
```

The two member accesses are identical. `p->member` is defined as `(*p).member`, with parentheses because `.` binds tighter than `*`. A pointer to a struct array uses the same arithmetic as any other pointer: after `pProduct = proArray;`, `pProduct + 1` points to `proArray[1]` and advances by `sizeof(struct Product)` bytes.

An uninitialised `struct Product *p;` has an indeterminate value. Initialise it with an address or `NULL` before dereferencing.

## Passing structs to functions

Passing a struct by value copies the whole object, including padding. Changes to the parameter's members do not reach the caller:

```c
void Reset(struct Product p) { p.nPrice = 0; }   /* caller unchanged */
```

Pass a pointer when the function must modify the object or when the struct is large:

```c
void Reset(struct Product *p) { p->nPrice = 0; }
```

Add `const` when the function only reads: `void Print(const struct Product *p)`.

The notes' `search` function needs more work:

```c
struct Student *search(struct Student *stud, int *n)
{
    char name[20];
    struct Student *student;
    scanf("%s", name);
    for (student = stud; student < stud + 6; student++)
        if (strcmp(student->cName, name) == 0) { *n = 1; break; }
    return student;
}
```

Four problems:

- `scanf("%s", name)` has no width. Use `%19s` for `char name[20]` and check the return value.
- The array length 6 is hardcoded. Pass the count as a parameter.
- If no name matches, the loop ends with `student == stud + 6`, a pointer one past the array. Returning it looks like success; dereferencing it is undefined behaviour. Return `NULL` on failure.
- The caller must not use `*n` as the only test, because the function can set it to 1 and still be wrong about the pointer. Return the pointer, or return an index and a status, not both.

A corrected shape is `struct Student *search(struct Student *stud, size_t count, const char *name)`, looping with an index and returning `NULL` when no element matches.

## Worksheet programs 4–9

### Program 4: distance between two points

`typedef struct { float x, y; } Point;` plus `Point points[2]` and `scanf("%f%f", &points[i].x, &points[i].y)` is correct, and `xCha`/`yCha` compute the horizontal and vertical differences. Include `<math.h>` for `fabs`. `fabs` takes a `double`, so the `float` is promoted; `fabsf` is the float-specific spelling.

### Program 5: five friends

`typedef struct Friend { ... } *PFriend;` defines both the struct tag `Friend` and the pointer alias `PFriend`. `Print(PFriend pf)` receives `&frinds[i]` and uses `->` correctly. One width is wrong:

```c
scanf("%31s", frinds[i].cName);   /* cName is char[30] */
```

A 31-character token plus the terminator needs 32 bytes. MSVC accepted 31 characters in a test and the next member began with the last character; use `%29s`. The `%63s` for `char cAddress[64]`, `%63s` for `cPostalCode[64]`, and `%11s` for `cPhoneNumber[12]` are all correct.

### Program 6: sort books by publication date

The struct stores year and month as strings and also as a combined `cYearAndMonth[8]`. `atoi("198612")` gives 198612, so comparing those integers orders by year then month. The sample data `{ "niaho","1986","12","198612" }` fits its fields. The commented-out input path uses `strcpy` then `strcat` into `cYearAndMonth`; `snprintf(books[i].cYearAndMonth, sizeof ..., "%s%s", year, month)` is safer. The unused `int i = 10;` can go.

### Program 7: list people

`struct PersonInfo pers[3] = { {"niaho",'M',35,},{"niaho1",'W',27},{"niaho2",'W',22} };` is valid. The trailing comma after `35` and the missing fourth value are allowed; `cYearAndMonth` is zero-filled. The `Print` format `%-11s%11c%15d` matches the three printed members. Nothing needs fixing beyond adding a real input path if the exercise is meant to read from the keyboard.

### Program 8: worker averages

The loop accumulates age, work age, and salary correctly, but the print divides by literal `3.0f` and `3` instead of `nTotal`. With the three sample workers the output is `age=28.0 work=3.3 salary=6033.3`; pass the count and divide by it. The prompt also asks for the number of workers in each age band, which this function does not compute at all. Add counters for the bands you define.

### Program 9: student report

This exercise asks for eight reports from an array of five students. The code hardcodes four students and calls only one of the eight functions.

- `PrintEachCourseAvg` computes the three course totals and averages but prints nothing. Add the `printf`.
- `PrintTotalAndAvg` compares a running `float totalAvg` starting at 0. It works for non-negative scores but leaves `pfTemp` as `NULL` if every student averages zero; the guard in `PrintStudentInfo` handles that.
- `PrintChinaAvgDiff` computes an unused math average, English average, and three unused counters. The printed difference is against the **course** average for Chinese, not the student's own average. Decide which one the prompt asks for and delete the dead calculations.
- `PrintALLMaxStudentInfo` compares `strcmp(pChina->cName, pMath->cName)` to decide whether two maxima belong to the same student. Two students with the same name would be treated as one. Compare the pointers instead: `pChina == pMath && pChina == pEnglish`.
- All three "maximum" functions initialise their maxima to `0.0f`, so negative scores would leave the pointer `NULL`.
- `PrintChinaFail` uses `< 60`, which matches a failing mark, and passes `&pf[i]` correctly.
- The prompt says to read five students from the keyboard; the `main` uses a hard-coded array of four. Add a bounded input loop with `%29s` for `cName` and `%f` for each score.

## Checklist

- End a struct definition with ASCII `;`.
- Initialise arrays with brace lists; copy into `char` members with a length-limited function.
- Pass a pointer when the function modifies a struct or the struct is large; add `const` otherwise.
- Return `NULL`, not one-past-the-end, when a search fails.
- Give every `scanf("%s", ...)` a width one less than the buffer size.
- Divide averages by the element count, not a literal.
