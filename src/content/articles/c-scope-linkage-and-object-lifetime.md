---
title: "C Scope, Linkage, and Object Lifetime"
description: "Three separate C questions: where a name is visible, which translation unit owns an object, and how long the object exists. The notes conflate all three."
slug: c-scope-linkage-and-object-lifetime
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-17T13:30:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Scope and Preprocessor Directives"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/BPjewlcMiiRmUhkIsYgciKd7npb"
    accessed: "2026-12-17"
corrections: []
---

The notes ask one question — "where can this name be used?" — and give three different answers under the word "scope": block scope, file scope, and project-wide scope. C separates the question into **scope**, **linkage**, and **storage duration**. Mixing them is why the rules in the notes contradict each other. This article untangles them. The preprocessor half of the same note is in the companion article on C macros and conditional compilation.

## Three questions, not one

- **Scope** answers: in which part of the source text is this identifier visible?
- **Linkage** answers: when two declarations name the same object or function, do they refer to the same entity?
- **Storage duration** answers: when does the object exist, and when does its value disappear?

An object can have block scope, internal linkage, and static storage duration all at once. A `static` local variable is the standard example. Calling it "global" because it lives for the whole program loses the important half of the story: its name is visible only inside the block.

## Scope: where the name is visible

### Block scope

A block is a compound statement, `{ ... }`. A variable declared inside it has block scope beginning at its declarator and ending at the closing brace. A parameter in a function declaration that is not a definition has function prototype scope; a parameter in a function definition has block scope that ends with the function body. Labels are the only names with function scope — they are visible everywhere in the function, including before their definition.

The notes describe block scope correctly but then add that names in different scopes follow the nearest-declaration rule: the nearest declaration wins. That is shadowing, and it has a precise form: an inner declaration hides an outer declaration of the same name from the point of the inner declaration to the end of the inner block.

```c
 int g_value = 1;

void f(void) {
    int g_value = 2;          /* hides the file-scope object */
    {
        int g_value = 3;      /* hides the outer local */
        printf("%d\n", g_value);  /* 3 */
    }
    printf("%d\n", g_value);      /* 2 */
}
```

To reach the hidden file-scope object there is no scope operator in C; rename one of them. Shadowing is legal but it is a common source of misread code, which is one reason the notes' `g_` prefix convention is useful.

### File scope

Any declaration at file scope — outside all functions and all blocks — has file scope, which extends to the end of the translation unit. It does **not** require `static`. The notes tie file scope to `static`, but `static` belongs to the next question, linkage, not to scope.

Removing `static` from a file-scope declaration does not shrink its scope. Adding `static` does not make it private to a block. It changes linkage.

There is no separate "global scope" in the C standard. What the notes call global scope is a file-scope declaration with **external linkage**, which other translation units can see by writing their own `extern` declaration.

## Linkage: which declaration owns the object

Linkage is a property of an identifier declared at file scope (or a function). C has external, internal, and no linkage.

- **External linkage**: the name denotes the same object or function in every translation unit that declares it with external linkage. A file-scope `int g_count = 0;` has external linkage by default.
- **Internal linkage**: the name denotes an object private to one translation unit. `static int g_count = 0;` at file scope has internal linkage. Another file can declare `extern int g_count;`, but the linker will not find a definition for it.
- **No linkage**: block-scope objects other than `extern` declarations have no linkage. Two local variables named `i` in two functions are different objects.

A two-file check makes the internal-linkage rule concrete. In one file:

```c
int g_external = 1;
static int g_internal = 2;
```

In another:

```c
extern int g_external;
extern int g_internal;
```

MSVC 14.39 compiles both, then fails at link time with `LNK2019: unresolved external symbol g_internal` when the second file uses it. Remove the `static`, and the same program links and prints the shared value.

### Declare in the header, define in the .c file

The notes' advice here is right: define the object in one `.c` file and put only an `extern` declaration in the header.

```c
/* globals.h */
extern int g_count;

/* globals.c */
int g_count = 0;
```

Every source file that includes `globals.h` gets the declaration, not a new object. If the header instead contained `int g_count = 0;`, each including translation unit would define the object, and the linker would report a multiple-definition error. The `g_` prefix is a naming convention only; C attaches no meaning to it.

Do not put `static` on a file-scope definition in a header if you intend one shared object. `static int g_count = 0;` in a header gives **one independent copy per translation unit**. That is occasionally useful, but it is the opposite of the shared global the notes describe.

## Storage duration: when the object exists

The notes give two lifetimes: global and static variables live "as long as the program", and local and block variables live "during function execution". The first half is right. The second is imprecise in three ways.

| Declaration | Storage duration | Scope | Initial value |
| --- | --- | --- | --- |
| `int g_count = 0;` at file scope | static | file | explicit initialiser |
| `static int g_count;` at file scope | static | file | zero-initialised |
| `static int local;` in a block | static | block | zero-initialised |
| `int local;` in a block | automatic | block | indeterminate |
| `int local = 5;` in a block | automatic | block | explicit initialiser |

1. An automatic local exists from the moment its block is entered until that block is left, not necessarily for the whole function execution. A variable declared in an `if` branch stops existing when the branch ends.
2. A `static` local has **static storage duration** but **block scope**. It is created before the program starts and keeps its value between calls, yet its name cannot be used outside the block. In a two-call test, a `static int s_count` printed 1 then 2, while an adjacent automatic `int automatic` printed 1 both times.
3. Objects with static storage duration are zero-initialised before any other initialisation. Automatic objects with no initialiser hold an indeterminate value; reading one before assigning is undefined behaviour.

C11 adds `_Thread_local` for thread storage duration; MSVC supports `__declspec(thread)` and C11 `_Thread_local` in recent versions. Allocated storage from `malloc` has its own duration, from the allocation until `free`.

A confusion worth clearing up: `static` does not mean "unchanging value". A static object can be modified freely. It means the object has static storage duration, or — at file scope — internal linkage.

## What to write in practice

- Keep the definition of a shared object in exactly one `.c` file, and expose `extern` declarations through a header.
- Use `static` at file scope for helpers and state that must not be visible from another translation unit.
- Use `static` inside a function when the value must survive across calls; do not expect the name to escape the block.
- Initialise every automatic local before reading it.
- Treat `g_` as a convention, not a rule the compiler enforces.
- If two scopes need the same name, rename one. Shadowing compiles, but a reader has to count braces to know which object is meant.
