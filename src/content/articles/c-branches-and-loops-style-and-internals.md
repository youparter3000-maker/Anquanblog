---
title: "C Branches and Loops: Style Rules, goto, and Compiler Internals"
description: "Brace and indentation rules, how an if-else chain compiles, switch case constraints, goto, infinite loops, and two worked exercises verified with MSVC."
slug: c-branches-and-loops-style-and-internals
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-20T08:33:51.000Z"
updatedAt: "2026-12-20T08:54:30.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Branches and Loops"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/ZokEw4y6oina6dkTqhqcOXRdnEe"
    accessed: "2026-12-18"
corrections:
  - date: "2026-12-20"
    note: "Corrected publishedAt: the initial value was entered two days early (18 Dec) instead of the actual publish time on 20 Dec."
  - date: "2026-12-18"
    note: "Clarified that argc includes the program name, so argc==1 means zero user arguments; stated the C integer-constant-expression rule for case labels instead of the source's jump-table-only rationale; added the C4716 missing-return and 20! overflow facts to the factorial exercise. Verified disassembly and outputs with MSVC 14.44 x86/x64."
---

Control flow is where style and semantics meet. A brace convention is a style choice, but a missing brace can change what the code means; a `case` label that looks like a value can be rejected by the compiler; a loop with no exit condition runs forever. The notes collect the conventions, the rules, and two exercises. This article covers those; syntax basics for `if`, `switch`, and loops are in the earlier control-flow article, and the compiler's jump-table machinery for `switch` is in the companion internals article.

## Indentation and column boundaries

The notes give one principle: indent to show code dependency. Nested blocks go one level deeper than the construct that owns them, so the layout shows which statements belong to which branch or loop. The exact number of spaces is a convention; consistency within a project is what makes the visual signal work.

VS2022 can draw a vertical **Editor Guidelines** line at a chosen column. It is a visual aid for line length, not a compiler rule. Turn it on under Tools → Options → Text Editor → General → **Show editor caret / Guidelines**, or configure the guideline column per language. The source spells the feature "Editor guidlines"; the menu uses "guidelines".

## Braces and their placement

The notes require braces on every branch, for two reasons. First, readability: a single-statement `if` without braces invites a second statement to be added later, which then sits outside the branch. Second, macros: a macro that expands to several statements behaves differently depending on whether the caller wrapped it in braces. Always braces removes both hazards.

Where the opening brace goes is a convention with two common answers:

- Linux / kernel style puts it on the same line as the `if`: `if (x) {`
- Microsoft style puts it on the next line.

Visual Studio's default formatting follows the Microsoft style. Neither affects the generated code.

## Inside an if-else chain

The notes disassemble a five-way `if / else if` chain. Under an x86 Debug build the shape is a linear sequence of comparisons:

```asm
cmp   dword ptr [argc],1
jne   next            ; not 1, try the next arm
...
push  offset string "..."   ; printf argument
call  _printf
add   esp,4           ; cdecl caller cleans up
jmp   end             ; skip the remaining arms
next:
cmp   dword ptr [argc],2
jne   ...
```

Every arm is tested in source order until one matches, and each matched arm jumps to the end. That is O(n) comparisons in the number of branches. The compiler is free to reorder or turn the chain into a table when the values allow it; the source's listing is a Debug build, and optimized builds may differ.

One wording correction: `argc` counts the program name itself. When `argc == 1`, the program was launched with **zero** user arguments, so a message saying "this program has 1 argument" is off by one. The count of user arguments is `argc - 1`.

## Constraints on case labels

The notes state that a `case` label must be an integer constant expression — an integer constant, a character constant, an enum value, or a combination of those — and that it cannot be a variable or a floating-point value. That is correct, but the reason given in the notes ("the table is an array structure, so it cannot be looked up") is an implementation detail, not the language rule.

C requires an integer constant expression because each `case` must have a single value fixed at compile time, distinct after conversion to the promoted type of the controlling expression. A variable has no compile-time value; `2.0` is a floating constant, not an integer constant expression. `2` is valid, and a character constant or enum member is valid because both are integer constant expressions.

Whether the compiler actually builds a jump table is a separate decision. A dense range of small integers usually becomes a table; sparse values or too few cases become a comparison chain. The language rule does not depend on which strategy is chosen.

The notes also recommend adding `break` to `default`. With `default` in the middle of the switch, omitting its `break` falls through into the following arm — a real bug if it was not intended. Put `break` on `default` unless the fallthrough is deliberate and marked.

## goto and its legitimate use

The notes name one classic use: jumping out of several nested loops at once. `break` leaves only the innermost loop, so unwinding multiple levels with flags is awkward. For that case:

```c
for (...) {
    for (...) {
        for (...) {
            if (found) goto done;
        }
    }
}
done:
/* continue here */
```

The notes also suggest flattening nested loops into helper functions to reduce the depth. That is usually the better long-term answer: a `return` from a helper exits any number of levels, and the helper can be named and tested. Keep `goto` for the case where the flat structure is clearer than the alternative, and keep the label visible and forward.

## Infinite loops

Three equivalent forms appear in the notes:

```c
for (;;) { }
while (1) { }
do { } while (1);
```

All three run until something inside the body transfers control out — `break`, `return`, `goto`, or a longjmp. C has no dedicated `loop` keyword; `for (;;)` is the idiomatic form and omits all three clauses. Compilers recognize these as unconditional loops and do not emit a condition test.

## Exercise 1: reproducing loops with goto

The attachment asks for `goto`-based versions of `do...while`, `while`, and `for`. The `do...while` version puts the body before the test, which is what makes it run at least once:

```c
nIndex = 0;
printf("Goto index: %d\n", nIndex);
nIndex++;
DOWHILE_START:
if (nIndex >= nLoopCount) goto DOWHILE_END;
printf("Goto index: %d\n", nIndex);
nIndex++;
goto DOWHILE_START;
DOWHILE_END:
```

The `while` and `for` versions differ only in that the test comes first. All three print indices 0 through 9 when `nLoopCount` is 10, matching the corresponding structured loops. Note that the labels in the source are reused in three separate functions; C labels are function-scoped, so that is legal.

This exercise demonstrates equivalence, not a recommendation. Structured loops state the exit condition at the top where a reader can see it; the `goto` version scatters it across a label, a conditional jump, and a backward jump.

## Exercise 2: factorial beyond 64 bits

The attachment first shows a `long long` factorial:

```c
long long CalFactorial(int targetNum)
{
    long long nResult = 1;
    for (int i = 1; i <= targetNum; i++) {
        nResult *= i;
    }
    printf("Factorial of n:\n%lld\n", nResult);
}
```

Two problems. The function declares `long long` but has no `return`; MSVC reports **C4716: "CalFactorial": must return a value**, and reading the result is undefined behavior. Add `return nResult;` or make the function `void`. Second, `long long` tops out at 20! = 2432902008176640000. 21! does not fit, and the overflow is silent.

For 13000! or 20000!, the attachment switches to decimal digits stored in a heap array. Each `int` holds one digit 0–9, least significant first:

```c
#define ARRAYLEN 80000
int *nArray = calloc(ARRAYLEN, sizeof(int));
*nArray = 1;
for (iIndex = 1; iIndex <= nTarget; ++iIndex) {
    for (jIndex = 0; jIndex <= kIndex; ++jIndex)
        *(nArray + jIndex) *= iIndex;
    for (jIndex = 0; jIndex <= kIndex; ++jIndex) {
        if (*(nArray + jIndex) > 9) {
            *(nArray + jIndex + 1) += *(nArray + jIndex) / 10;
            *(nArray + jIndex) %= 10;
            if (jIndex == kIndex) kIndex++;
        }
    }
}
```

Multiply every digit by the next factor, then propagate carries from low digit to high, extending `kIndex` when the top digit overflows. Print from `kIndex` down to 0. The bound is adequate: 20000! has 77338 decimal digits and 13000! has 47838, both below `ARRAYLEN = 80000`. I compiled the routine under MSVC 14.44 and checked 30! against an arbitrary-precision reference; the digits match exactly. The array is freed at the end.

## Checklist

- Indent by dependency; the editor guideline column is a visual aid, not a rule.
- Braces on every branch; brace placement is convention, not semantics.
- `argc` includes the program name: `argc == 1` means no user arguments.
- A `case` label is an integer constant expression; a jump table is an implementation choice, not the rule.
- Put `break` on `default` unless fallthrough is intentional.
- Prefer a helper function over `goto` for deep nesting; `for (;;)` is the idiomatic infinite loop.
- Give a `long long` factorial a `return`, and remember 20! is its ceiling.
