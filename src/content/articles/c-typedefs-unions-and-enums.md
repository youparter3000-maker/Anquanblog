---
title: "C Typedefs, Unions, and Enums"
description: "How typedef names are declared, how unions overlap storage, and why enum constants start at zero unless you assign a value explicitly."
slug: c-typedefs-unions-and-enums
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:48:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Composite Data Types"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/WQmmw4v1NigwofkMMpOc62m2nAb"
    accessed: "2026-12-17"
corrections: []
---

`typedef`, `union`, and `enum` solve three different problems: naming a type, sharing storage between members, and giving integer constants readable names. The notes introduce all three in a few lines, but the enum example is off by one and the union example relies on an implementation detail. This article corrects both and adds the three exercises the attachment provides. Structs are covered in the companion article.

## typedef names a type

A `typedef` declaration introduces a new name for an existing type. It does not create a new type, allocate storage, or define a new set of conversions.

```c
typedef long double ACC;
typedef int MYINT, INTERGER, *PINT;
typedef int INT_ARRAY[100];
typedef struct Student { char cName[30]; int nScore; } Student;
```

`ACC` is another spelling of `long double`. `PINT` is a pointer to `int`. `INT_ARRAY` is an array type: `sizeof(INT_ARRAY)` printed 400 on MSVC, because 100 `int` values at 4 bytes each is 400. A typedef for an array keeps the size in the name, which is useful for fixed-size buffers:

```c
INT_ARRAY scores;          /* int scores[100] */
void Fill(INT_ARRAY *a);   /* pointer to an array of 100 ints */
```

The `typedef struct Student { ... } Student;` form defines a tag and an alias in one declaration. Both `struct Student` and `Student` name the same type. A typedef to a pointer hides the indirection, so use it sparingly; a reader seeing `PStudent p` does not immediately know that `p` must be dereferenced.

### What <stdint.h> actually does

The notes say `#include <stdint.h>` "redefines all data types" and then paste a block from the MSVC implementation of that header, complete with `_VCRT_COMPILER_PREPROCESSOR` and `#pragma warning`. That block is library internals, not source you should copy.

The standard header defines typedef names for integer types with specified widths when the implementation supports them: `int8_t`, `int16_t`, `int32_t`, `int64_t`, and the unsigned forms. On MSVC these are typedefs for `signed char`, `short`, `int`, `long long`, and their unsigned versions. It does not replace the built-in types and does not guarantee that every width exists. Use the `uint8_t` style when the exact width matters, as in the byte-inspection example below.

## Unions overlap their members

A union object has enough storage for its largest member, and all members start at the same address. Writing one member and reading another reinterprets the bytes; it is not a conversion.

```c
typedef union unFoo {
    int n;
    char sz[16];
    double dbl;
} Foo;
```

The notes use a union to inspect the bytes of an `int`:

```c
struct tagByte4 { uint8_t b1, b2, b3, b4; };
union unInt { struct tagByte4 bts; int n; };

int main(void)
{
    union unInt u = {0};
    u.n = 0x12345678;
    /* b1 b2 b3 b4 hold the four bytes */
}
```

On the little-endian MSVC build used here the bytes printed as `78 56 34 12`. That order is not required by C: a big-endian target prints `12 34 56 78`. Reading a member other than the last one written is implementation-defined and can produce a trap representation. For byte inspection, an `unsigned char *` pointed at the object is the clearer tool:

```c
unsigned char *bytes = (unsigned char *)&value;
for (size_t i = 0; i < sizeof value; i++) printf("%02x ", bytes[i]);
```

Also note that the notes write `void main()`. That is not a C signature; use `int main(void)`.

## Enums are integer constants

```c
enum Colors { Red, Green, Blue };
```

The notes claim `Red` is 1, `Green` is 2, and `Blue` is 3. They are 0, 1, and 2. Enumeration constants start at zero and increase by one unless you assign a value explicitly. A test build printed `enum Red=0 Green=1 Blue=2`.

To start at 1, write `enum Colors { Red = 1, Green, Blue };`. An explicit value affects that name and the following names continue from it. Enumeration constants have type `int` in C; the enum type itself is compatible with an integer type chosen by the implementation. They are not string values and are not checked for membership: assigning `100` to a variable of an enum type is allowed by C.

## Worksheet programs 1–3

### Program 1: number to colour string

The prompt asks for an enum of colours and a number-to-name display. A `switch` is the direct implementation:

```c
enum Color { COLOR_RED, COLOR_GREEN, COLOR_BLUE };

const char *ColorName(int value)
{
    switch (value) {
        case COLOR_RED:   return "red";
        case COLOR_GREEN: return "green";
        case COLOR_BLUE:  return "blue";
        default:          return "unknown";
    }
}
```

Read the input with `scanf("%d", &value)` and check that it returns 1. A prefix such as `COLOR_` avoids collisions with other identifiers; the notes' bare `Red` is fine in a small program.

### Program 2: number to month string

The same pattern works with `enum Month { JAN = 1, FEB, MAR, ... DEC };`. Starting at 1 is deliberate here: users think of January as month 1. An array of twelve `const char *` strings indexed by `month - 1` is shorter than a twelve-case `switch`, but validate that `1 <= month && month <= 12` before indexing.

### Program 3: a grade stored as letter or number

The attachment stores a grade in a union:

```c
typedef union UStudentGrade { char cGrade; int nGrade; } UStudentGrade;
```

Students scoring 90 and above get `'A'`, 80–89 get `'B'`, and so on; scores below 60 are stored numerically in `nGrade`. The display tests `cGrade >= 65 && cGrade <= 68` to decide which member to print. For the sample marks 95, 85, 75, 65, and 50, that prints `A B C D 50`, which is right on this compiler.

The design has no tag telling which member is valid. Reading `cGrade` after writing `nGrade` inspects the low byte of the integer, and reading `nGrade` after writing `cGrade` leaves the upper bytes indeterminate. It works on MSVC because of how the bytes happen to land, not because the union knows which member you meant. Add a discriminant:

```c
typedef struct Grade {
    int kind;              /* 0 = numeric, 1 = letter */
    union { int nGrade; char cGrade; } value;
} Grade;
```

Then branch on `kind` when displaying. With that change the output does not depend on byte order or on the previous value of unused bytes. Check every `scanf` call as well.

## Checklist

- A typedef is a new name, not a new type; array typedefs keep their size.
- Treat `<stdint.h>` as a set of typedefs supplied by the implementation, not as code to copy.
- A union overlaps storage; byte order and the last written member matter.
- `enum` constants start at 0 and have type `int` in C.
- Use a tag when a record can hold one of several different kinds of value.
