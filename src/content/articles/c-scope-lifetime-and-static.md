---
title: "C Scope, Lifetime, and static: Storage Duration, Linkage, and State Machines"
description: "Scope vs. lifetime in C: block, local, global, and static variables, static encapsulation, extern C linkage, and a state machine that counts words."
slug: c-scope-lifetime-and-static
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-26T16:47:16.000Z"
updatedAt: "2026-12-26T16:47:16.000Z"
sources:
  - title: "Program Memory Layout, Scope, and Lifetime"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/MvR2wn3YQicht6k5od5cvuTYnHe"
    accessed: "2026-12-27"
  - title: "Calling C++ from C"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/Mt6RwhtEMihmF7k1yuFcHgAJnkf"
    accessed: "2026-12-27"
corrections: []
---

## Scope is a compile-time rule; lifetime is a runtime rule

Two questions are easy to conflate: *where may the identifier be used?* and *when does the object have valid storage?*

**Scope** is the region of source text in which a name is visible. It is checked by the compiler. **Lifetime**, called *storage duration* in the C standard, is the interval during which an object exists and holds a valid value. Storage can be allocated while an identifier is out of scope; conversely, a name can be in scope for an object whose lifetime has not yet begun (a `static` local declared later in a function, for example).

The source note's table mixed the two up in two rows. Here is the corrected mapping:

| Kind | Scope (identifier visibility) | Storage duration / lifetime | Typical storage |
| --- | --- | --- | --- |
| Block variable (`int i;` inside `{ }`) | From its declaration to the closing `}` | **Automatic**: begins at its declaration (or block entry for certain VLAs), ends when the block is exited | Stack or register |
| Function parameter / local automatic variable | Parameters: function body; locals: declaration to end of enclosing block | Parameters are initialized on entry; locals begin at declaration; all end on function return | Stack or register |
| Global variable at file scope (`int g;`) | From its declaration to the end of the translation unit; other translation units only through `extern` | **Static**: the entire execution of the program | Static data (`.data` or `.bss`) |
| `static` global at file scope | From its declaration to the end of the translation unit; **internal linkage**, so no other translation unit can name it | **Static**: the entire execution of the program | Static data (`.data` or `.bss`) |
| `static` local inside a function | From its declaration to the end of its enclosing block | **Static**: the entire execution of the program; initialized once, not on every call | Static data (`.data` or `.bss`) |

Two corrections to the original table matter:

- A block variable's lifetime ends **at the end of its block**, not at the end of the function. A compiler may reserve stack slots for all of a function's automatic variables in the prologue, but that optimization does not extend the C object's lifetime to function exit.
- Static storage duration is **the entire execution of the program**, not "module start to module end". A *translation unit* is a compile-time concept; in a Windows executable, objects in the main module live until the process ends. (For a DLL, its static objects are torn down when the DLL is unloaded, which is still a loader event rather than a C "module lifetime" rule.)

"Global scope = the whole project" is also too loose. A non-`static` file-scope variable has **external linkage**, meaning other translation units can refer to it if they declare `extern int g;`, but the identifier itself is not automatically visible in another `.c` file. Add `static` and you get **internal linkage**: the name is private to that translation unit, which is exactly what "static global variable is a constrained global" means.

## Why `(&n)[-1]` is not a way to reach an out-of-scope variable

The note illustrates the scope/lifetime distinction with this snippet:

```c
int n = 20;
int test = 0;
{
    int i = 8;   /* special local: block scope */
}
i = 9;           /* constraint violation: i is not in scope */
test = (&n)[-1]; /* undefined behavior */
printf("Hello World! %d\n", (&n)[-1]);
```

The point the note is reaching for is real: leaving the block does not necessarily erase the stack bytes that once held `i`, because stack frames are reused rather than wiped. But `(&n)[-1]` is **undefined behavior**, not a legal access mechanism. `&n` points to a single `int`; subtracting 1 forms a pointer outside that object, and dereferencing it violates the C object bounds rules. A compiler is free to place `i` somewhere else, reuse that slot for another temporary, or eliminate `n` and `i` into registers entirely. Modern builds add `/GS` stack cookies and ASLR on top of that. Treat this expression as evidence that lifetime and scope are different concepts, never as a technique.

Two nearby claims in the source also need correction:

- **The result of an assignment is not an lvalue in C.** `a = b = 1` works because assignment is right-associative and yields the value assigned, not because `(a = b)` is a modifiable lvalue. `&(a = b)` is invalid in C; C++ does make assignment return an lvalue, so `(a = b) = 3` compiles there and not in C.
- **`'\n'` is an `int` character constant, not an object on the stack.** Its compile-time value is 10 (`0x0A`). String literals such as `"\n"` have static storage duration and usually sit in read-only data; neither is allocated on the stack at the line where it appears.

## `static` as encapsulation

At file scope, `static` restricts linkage to the current translation unit. That gives C a simple way to keep a piece of state private and expose only controlled operations on it:

```c
/* counter.h */
#ifndef COUNTER_H
#define COUNTER_H

int SetValue(int nNewValue);
int GetValue(void);

#endif
```

```c
/* counter.c */
#include "counter.h"

static int g_nTest3 = 100;   /* internal linkage: invisible to other .c files */

int SetValue(int nNewValue)
{
    g_nTest3 = nNewValue;
    return g_nTest3;
}

int GetValue(void)
{
    return g_nTest3;
}
```

Compared with the source snippet, the dead `if (1) { }` block is removed and `GetValue()` becomes `GetValue(void)` — in C, an empty parameter list declares *unspecified* parameters, not "no parameters". Callers outside `counter.c` can only read and write `g_nTest3` through the two functions, much like a private field with accessors. One caveat the note omits: plain `static int` provides **no thread safety**. Concurrent calls to `SetValue` and `GetValue` from different threads are a data race; use `_Atomic int` (`<stdatomic.h>`) or a mutex when shared across threads.

A `static` local provides the other half of the picture:

```c
int NextId(void)
{
    static int s_id = 0;   /* one object for the whole program */
    return ++s_id;
}
```

`s_id` is nameable only inside `NextId`, yet it lives for the entire program and keeps its value between calls. An automatic local would be recreated and re-initialized on every call. Because `s_id` has static storage duration, an omitted initializer would zero-initialize it; its explicit `0` costs no bytes in the exe (on MSVC, see the `.bss` discussion in the previous article).

## C and C++ mixing: `extern "C"` and linkage

The note's cross-reference to calling C++ from C is about *linkage*, the same property `static` controls in the opposite direction. C++ mangles function names to encode parameter types, so a C object file cannot resolve `foo(int, int)` by the plain symbol `foo`. The C++ side must suppress mangling with `extern "C"`:

```c
/* mylib.h — includable from both C and C++ */
#ifndef MYLIB_H
#define MYLIB_H

#ifdef __cplusplus
extern "C" {
#endif

int __cdecl foo(int x, int y);

#ifdef __cplusplus
}
#endif

#endif
```

```cpp
/* mylib.cpp */
#include <stdio.h>
#include "mylib.h"

extern "C" char g_szBuf1[];   /* C globals defined in main.c */
extern "C" char g_szBuf2[];

extern "C" int __cdecl foo(int x, int y)
{
    puts(g_szBuf2);
    return x + y;
}
```

A C translation unit including `mylib.h` can then call `foo(10, 20)` and get `30`. Three details worth stating plainly:

- `extern "C"` changes the **linkage and calling convention of the name**, not the language of the body. The function is still compiled as C++.
- `__cdecl` is an x86 MSVC calling convention in which the caller cleans the stack arguments. On x64 Windows there is effectively one calling convention and MSVC accepts `__cdecl` as a no-op; the annotation is a 32-bit MSVC detail, not standard C.
- `#ifdef __cplusplus` lets the same header serve both languages, which the source's bare `.h` could not do if compiled as C++.

## Counting words with a state machine

The note's "devices abstracted as files and streams" heading actually contains a word-counting exercise, a remark that Windows message loops are state machines, and a `bool` / `BOOL` aside. Retitling it to what it teaches: a state machine is a variable that remembers which *phase* of a sequence you are in, so the action depends on the previous input as well as the current one.

The original example counts words in `"I   Love   Hello  Name C C++"`:

```c
char szBuf[] = "I   Love   Hello  Name C C++";

int isSplit = 1;             /* 1 = currently in a separator */
size_t iIndex = 0;
size_t nWordCount = 0;
for (iIndex = 0; iIndex < strlen(szBuf); ++iIndex)
{
    if (isSplit && szBuf[iIndex] != ' ')   /* separator -> word: word starts */
    {
        nWordCount++;
        isSplit = 0;
    }

    if (!isSplit && szBuf[iIndex] == ' ')  /* word -> separator: word ends */
    {
        isSplit = 1;
    }
}

printf("%zu", nWordCount);   /* 6 */
```

![State machine for counting whitespace-separated words](/figures/word-count-state-machine.svg)

A word is counted only on the `OUT_OF_WORD → IN_WORD` transition. Starting with `isSplit = 1` means a string that begins with a non-space still counts its first word, and runs of two or three spaces produce no extra counts. For the sample string the six transitions occur at `I`, `Love`, `Hello`, `Name`, `C`, and `C++`. That is the same transition logic behind parsers and event-driven loops — a Windows message loop is a state machine in the broader sense, dispatching on current state plus incoming message.

Three fixes make the example correct and portable:

1. **`%zu` for `size_t`.** The source used `printf("%d", nWordCount)` on a `size_t`, which is undefined behavior and prints nonsense on 64-bit builds where `size_t` is 8 bytes.
2. **`isspace` instead of `== ' '`.** Tabs, newlines, and carriage returns are separators too. Cast the argument to `unsigned char` — passing a negative `char` value to `isspace` is undefined behavior.
3. **`bool` instead of an `int` flag** (C99 `<stdbool.h>`), and cache the length rather than calling `strlen` on every iteration:

```c
#include <ctype.h>
#include <stdbool.h>
#include <stdio.h>

size_t count_words(const char *s)
{
    bool in_word = false;
    size_t count = 0;

    for (; *s != '\0'; ++s)
    {
        bool sep = isspace((unsigned char)*s) != 0;
        if (!in_word && !sep)   /* separator -> word */
        {
            ++count;
            in_word = true;
        }
        else if (in_word && sep) /* word -> separator */
        {
            in_word = false;
        }
    }
    return count;
}
```

`in_word` is itself a block variable with automatic storage duration: its lifetime begins when `count_words` is entered and ends when it returns, and its scope is the function body. The state machine is a concrete instance of the scope and lifetime rules above.

One correction to the note's type remark: **C++ `bool` is a distinct built-in type, not a `char` typedef.** `sizeof(bool)` is implementation-defined and is typically 1 byte. C89 had no boolean type; C99 added `_Bool` and `<stdbool.h>`'s `bool` macro, and C23 made `bool` a keyword. Win32's `BOOL`, separately, is `typedef int BOOL` — 4 bytes on both 32-bit and 64-bit Windows, with `TRUE` = 1 and `FALSE` = 0 — while Win32 `BOOLEAN` is an unsigned char. Do not confuse any of these with each other.

## Encapsulation is a design property, not a language monopoly

The note closes with "object-oriented programming is a design feature, not a language feature." The useful version of that statement is: *encapsulation* — hiding representation behind an interface — is a design goal, and C can achieve it with file-scope `static` for hidden state plus an incomplete struct type in the public header:

```c
/* widget.h */
struct Widget;                 /* incomplete: callers cannot see the fields */
struct Widget *WidgetCreate(void);
void WidgetDestroy(struct Widget *w);
```

C++ adds language-level support (classes, access specifiers, constructors), but the underlying idea of keeping callers dependent on an interface rather than a layout is the same. The source's priority order for judging a program — reliability and stability first, then disk space and efficiency — fits here: `static`-based encapsulation buys reliability by shrinking the surface of names that can accidentally collide or be mutated, at essentially zero runtime cost.
