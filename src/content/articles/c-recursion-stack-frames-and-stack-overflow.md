---
title: "C Recursion: Stack Frames, Stack Overflow, and Backtracking"
description: "How recursive calls build x86 stack frames, why stack overflow (0xC00000FD) happens, and fixes to the factorial, prime, combination, and maze examples."
slug: c-recursion-stack-frames-and-stack-overflow
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-22T00:41:54.000Z"
updatedAt: "2026-12-22T00:41:54.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Function: Recursion"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/UbrswQk6gicrb3kijqQcRsH9n5b"
    accessed: "2026-12-22"
corrections:
  - date: "2026-12-22"
    note: "Corrected the claim that addresses beginning 0040 or 0046 identify the code and heap segments, the 12-byte saved-register explanation, and main's stack arguments to their x86 MSVC / 32-bit PE context. Fixed syntax, format-specifier, brace, and base-case bugs in fac; the eN==0 and negative-exponent bugs in DoublePower; the misnamed, overflow-prone combination routine; 1 counted as prime; the unreachable second return in IsPrim; and missing bounds checks in the maze walker. Translated all Chinese comments and string literals to English."
---

Recursion is one topic, but the notes mix four layers of it: the stack frame a call builds, the base case that stops the descent, the stack overflow when it does not stop, and a set of C programs that put recursion to work. This article keeps that order and fixes the errors in the sample code. The calling-convention and frame-layout details are covered in the companion article on C function calls; here the focus is what recursion does to the stack and how to write it safely.

## What a stack frame is, and what those address prefixes do not mean

A stack frame is a block of memory on the thread's stack holding a function's return address, saved registers, arguments, and local variables. It is a runtime structure. Assembly code is different: it is the byte stream of instructions in the code section of the executable. The notes list debugger windows alongside these ideas — Memory, Watch, Call Stack, Registers, and Disassembly — which is the right instinct: match each window to the layer it exposes.

The notes then claim that addresses starting with `0040` are the code segment and addresses starting with `0046` are the heap. That is not a general rule. On 32-bit Windows PE executables built with the default image base `0x00400000`, `.text` commonly starts near `0x00401000`, so `0x0040xxxx` is often code — but only under that default base. `/BASE` and ASLR move the image, and a 64-bit process is based at `0x0000000140000000` by default. An address like `0x0046xxxx` is simply a few sections further into the same image (`.data`/`.rdata` or a later section), not "the heap"; heap allocations come from the heap manager at addresses that vary from run to run. Do not classify memory by address prefix. Use the debugger's Memory Map and symbol information to tell code, data, stack, and heap apart.

The "12 bytes of saved register environment" also needs context. In an x86 MSVC non-leaf function, the prologue typically saves the callee-saved registers with `push ebx`, `push esi`, `push edi` — three 32-bit registers, `3 * 4 = 12` bytes — before `push ebp / mov ebp, esp` or alongside frame setup. Twelve bytes is the size of that three-register save area on x86, not a universal frame size; optimized builds and x64 use different prologues and different saved-register rules.

The notes say `main` receives three parameters on the stack: the argument count, an array of pointers, and an environment parameter. The signature is `int main(int argc, char *argv[], char *envp[])`: `argc`, `argv`, and `envp`. The CRT startup code pushes these before calling `main`. Two qualifications: `envp` is an MSVC/CRT extension, not ISO C; and "on the stack" describes x86 `__cdecl`, whereas x64 passes the first three arguments in `RCX`, `RDX`, and `R8`.

## Recursion, the base case, and 0xC00000FD

Recursion decomposes a problem from the outside in until it reaches a case with a direct answer, then returns outward through the pending calls. The innermost solvable case is the **base case** — the exit of the recursion. Each call still consumes a stack frame on the way in, and none of those frames is released until the returns unwind back out.

When the stack's reserved space runs out, Windows raises `0xC00000FD`, which is `STATUS_STACK_OVERFLOW`. The notes are right about the constant. What matters is why the reservation runs out: either the recursion never reaches a base case, or it does, but the depth times the per-frame size exceeds the reserved stack.

## When recursion overflows, and how to fix it

Two causes, matching the notes:

- **No exit.** A missing or unreachable base case recurses until the stack is exhausted.
- **Too much stack for the default reservation.** MSVC links with a 1 MB default stack reservation (`/STACK` default, `0x100000 = 1048576` bytes = 256 pages of `0x1000 = 4096` bytes each, the 4 KiB Windows page size). VC6.0's 1 MB default matches this. Deep recursion, or large local arrays in each frame, blows past it even with a valid base case.

Three remedies, again from the notes, with the trade-offs made explicit:

1. **Rewrite as a loop.** Each recursive call builds a frame; an iterative loop reuses one frame and avoids the call/return overhead, so it is faster for deep linear work and cannot overflow the call stack. Readability is the reason to keep recursion where the structure is a tree, a graph, or a backtracking search.
2. **Increase the stack reservation.** Link with `/STACK:reserve[,commit]`. Windows rounds the reserve to allocation granularity and commits in pages, so specify sizes as multiples of the `0x1000` page size. This buys depth, not correctness: an infinite recursion still overflows, just later.
3. **Move state off the stack.** Allocate the explicit stack or working state on the heap, or spill it to disk (a memory-mapped file or scratch file) when it outgrows memory. This is the general way to turn an arbitrarily deep recursion into an iterative program with a heap- or file-backed stack.

The notes frame the choice as loops for linear problems and recursion for nonlinear ones such as mazes. That is a useful rule of thumb, not a law: iteration with an explicit stack solves nonlinear problems too, and recursion solves linear ones. Storage media (SSD, disk, memory) and data layout (sequential arrays versus trees and graphs) affect which approach fits, but the deciding factor is whether the control flow is naturally a stack of pending subproblems.

## Factorial: descent, unwind, and the bugs in `fac`

The notes' first example is `fac`. Here is the corrected program:

```c
#include <stdio.h>

long fac(int n)
{
    if (n <= 1)
        return 1L;   /* 1L is a long integer constant */
    return n * fac(n - 1);
}

int main(void)
{
    int m;
    if (scanf("%d", &m) != 1)
        return 1;
    printf("%2d!=%ld\n", m, fac(m));
    return 0;
}
```

The notes' version fails in five ways:

- `if (n= =1)` has a space inside `==` and will not compile. It is `if (n == 1)`.
- `void main()` is non-standard; conforming C requires `int main(void)` (MSVC tolerates `void main`, but it is not portable).
- `scanf (“%d”,&m);` uses curly quotes instead of `"`, another syntax error. Checking the return value also avoids acting on invalid input.
- `printf("%2d!=%d\n",m,fac(m));}` has a stray closing brace, and uses `%d` for a `long` result. Use `%ld`.
- The base case `n == 1` leaves `fac(0)` (and negative `n`) with no exit, so it recurses into a stack overflow. `if (n <= 1) return 1L;` covers `0! = 1` and stops negative inputs.

There is also a value-range limit the notes do not mention: on MSVC, `long` is 32-bit on both x86 and x64 (LLP64), so `fac` overflows a signed `long` starting at `13! = 6227020800`, which exceeds `2147483647`. Use `unsigned long long` (good to `20!`) or a big-integer routine for larger factorials.

For `m = 3`, the descent builds three pending calls and the unwind resolves them:

```
descent                       unwind
fac(3) -> 3 * fac(2)          fac(3) = 3 * 2 = 6
fac(2) -> 2 * fac(1)          fac(2) = 2 * 1 = 2
fac(1) -> 1                   fac(1) = 1
```

The figure in the notes writes the same chain as `F(3) = F(2) * 3`, `F(2) = F(1) * 2`, `F(1) = F(0) * 1`, `F(0) = 1`, taking `0!` as the base case. Both descriptions agree because `0! = 1! = 1`; the corrected `n <= 1` base case matches the figure's `F(0) = 1` result while also being safe for negative input.

## Maze backtracking

The second example walks a character maze. The notes contain two near-identical copies of `printMaze` and `moveMaze`; this is the corrected version, with the duplicate removed:

```c
#include <stdio.h>
#include <stdlib.h>

#define MAZE_COLS 22

void printMaze(char nArr[][MAZE_COLS], int nRow)
{
    for (int i = 0; i < nRow; i++)
        printf("%s\n", nArr[i]);
}

/* The notes use '0' for an open cell, '$' for the goal,
   and '1' for a wall. '\\1' and '\\2' are visited markers. */
void moveMaze(char nArr[][MAZE_COLS], int initX, int initY, int nRow)
{
    system("cls");
    printMaze(nArr, nRow);
    system("pause");

    if (initX < 0 || initX >= nRow || initY < 0 || initY >= MAZE_COLS)
        return;
    if (nArr[initX][initY] == '$')
    {
        printf("Passed\n");
        system("pause");
        exit(0);
    }
    if (nArr[initX][initY] != '0')
        return;

    /* Mark this cell as on the current path. */
    nArr[initX][initY] = '\1';

    if (nArr[initX - 1][initY] == '0' || nArr[initX - 1][initY] == '$')
        moveMaze(nArr, initX - 1, initY, nRow);
    if (nArr[initX][initY + 1] == '0' || nArr[initX][initY + 1] == '$')
        moveMaze(nArr, initX, initY + 1, nRow);
    if (nArr[initX + 1][initY] == '0' || nArr[initX + 1][initY] == '$')
        moveMaze(nArr, initX + 1, initY, nRow);
    if (nArr[initX][initY - 1] == '0' || nArr[initX][initY - 1] == '$')
        moveMaze(nArr, initX, initY - 1, nRow);

    /* Dead end: mark as visited so later paths skip it. */
    nArr[initX][initY] = '\2';

    system("cls");
    printMaze(nArr, nRow);
    system("pause");
    return;
}

int main(void)
{
    char chArray[][MAZE_COLS] = {
        "111111111111111111111",
        "100011111111111111011",
        "101011111111000011$11",
        "101000000000011111011",
        "100011111111011111011",
        "101000000111011111011",
        "100011110000000000011",
        "111111111111111111111"
    };
    moveMaze(chArray, 1, 1, sizeof(chArray) / sizeof(chArray[0]));
    return 0;
}
```

Three corrections matter here. First, the notes index `nArr[initX - 1]` and `nArr[initX + 1]` without checking bounds; they rely on the ring of `'1'` walls, but a missing border makes that an out-of-bounds read. The guards at the top of `moveMaze` fix it. Second, `'\1'` and `'\2'` are ASCII SOH and STX control characters that render as a smiley and a frowny only under the old console raster font and code page the notes mention; on a modern UTF-8 terminal they are invisible or garbled. They work as visited markers only because neither equals `'0'` nor `'$'`, so use an ordinary character such as `'*'` for a portable version. Third, `system("cls")`, `system("pause")`, and `exit(0)` are Windows-console specific, and calling `system("pause")` at every step makes the walk slow; they are kept verbatim to match the notes but are not portable.

The recursion itself is depth-first backtracking: descend into the first open neighbor, mark the cell on the way in, and if no branch reaches `'$'`, mark it as a dead end (`'\2'`) on the way out so later branches do not revisit it.

## Recursive functions, with the defects corrected

The final block collects recursive routines and a `main` that exercises them. Each of the notes' functions has a subtle problem worth fixing.

```c
#include <stdio.h>
#include <math.h>

double DoublePower(double dblBase, int eN)
{
    if (eN == 0)
        return 1.0;
    if (eN < 0)
        return 1.0 / DoublePower(dblBase, -eN);
    return DoublePower(dblBase, eN - 1) * dblBase;
}

int CalFactorialUseRecursion(int nNum)
{
    if (nNum == 1 || nNum == 0)
        return 1;
    return CalFactorialUseRecursion(nNum - 1) * nNum;
}

/* C(nTotal, nSelectNum): combinations, not permutations.
   Computed by cancellation so intermediate products stay small. */
int CalcComb(int nTotal, int nSelectNum)
{
    if (nSelectNum < 0 || nSelectNum > nTotal)
        return 0;
    if (nSelectNum > nTotal - nSelectNum)
        nSelectNum = nTotal - nSelectNum;

    long long res = 1;
    for (int i = 1; i <= nSelectNum; i++)
    {
        res = res * (nTotal - nSelectNum + i) / i;
    }
    return (int)res;
}

int FibUseRecursion(int nNum)
{
    if (nNum <= 0)
        return 0;
    if (nNum == 1 || nNum == 2)
        return 1;
    return FibUseRecursion(nNum - 1) + FibUseRecursion(nNum - 2);
}

/* Print a palindrome from ch down to 'a' and back up. */
void PrintPalindrome(char ch)
{
    printf("%c", ch);
    if (ch <= 'a')
        return;
    PrintPalindrome(ch - 1);
    printf("%c", ch);
}

int IsPrimUseRecursion(int nNum, int nPreNum)
{
    if (nNum <= 1)
        return 0;
    if (nPreNum == 1 || nPreNum == 0)
        return 1;
    if (nNum % nPreNum == 0)
        return 0;
    return IsPrimUseRecursion(nNum, nPreNum - 1);
}

/* Upward trial division from 2 to sqrt(nNum). */
int IsPrimUseRecursion1(int nNum, int nBaseNum)
{
    if (nNum <= 1)
        return 0;
    if (nBaseNum > (int)sqrt((double)nNum))
        return 1;
    if (nNum % nBaseNum == 0)
        return 0;
    return IsPrimUseRecursion1(nNum, nBaseNum + 1);
}

int IsPrim(int nNum)
{
    return IsPrimUseRecursion1(nNum, 2);
}

int main(void)
{
    printf("1.2 to the power of 3 is: %f\n", DoublePower(1.2, 3));
    printf("Combinations of 3 from 10: %d\n", CalcComb(10, 3));
    printf("First 20 Fibonacci numbers:\n");
    for (int i = 1; i <= 20; i++)
    {
        printf("%5d", FibUseRecursion(i));
        if (i % 5 == 0)
            printf("\n");
    }
    printf("Palindrome: ");
    PrintPalindrome('c');
    printf("\nPrimes below 10:");
    for (int i = 2; i < 10; i++)
    {
        if (IsPrim(i))
            printf("%5d", i);
    }
    printf("\n");
    return 0;
}
```

The defects in the notes' versions:

- **`DoublePower`** stops only at `eN == 1`. `DoublePower(x, 0)` never reaches that case and recurses into a stack overflow, and a negative exponent does the same. The base case is `eN == 0` returning `1.0`, with negative exponents handled by the reciprocal. (For `INT_MIN`, `-eN` still overflows; an iterative power or wider exponent type handles that.)
- **`CalPermAndComb`** is misnamed and fragile. Its formula `n! / (k! * (n-k)!)` computes **combinations** C(n, k), not permutations — the Chinese comment describes "how many ways to pick x from n", which is combinations. Computing three `int` factorials first overflows quickly: `13!` alone exceeds a 32-bit `int`, and the denominator product overflows even sooner. `CalcComb` above uses multiplicative cancellation in `long long` and returns `120` for C(10, 3).
- **`CalFactorialUseRecursion`** has a sound base case (`nNum == 1 || nNum == 0`), but returns `int`, so it overflows past `12!`. `FibUseRecursion` is correct for positive `nNum` but exponential in time because it recomputes the same subproblems; memoization or iteration makes it linear. Neither is fixed by adding recursion depth.
- **`PrintPalindrome('c')`** prints `cbabc`. It relies on the caller passing a lowercase letter at or above `'a'`; the guard `ch <= 'a'` prints the center letter once and stops.
- **`IsPrimUseRecursion`** in the notes' first version treats `nNum == 1` as prime: called as `IsPrimUseRecursion(i, i - 1)` with `i = 1`, it hits `nPreNum == 0` and returns `1`. One is not prime. The `if (nNum <= 1) return 0;` guard fixes it, as does the later `IsPrimUseRecursion1` variant that tests upward from 2. Note also that `IsPrimUseRecursion1` recomputes `sqrt(nNum)` at every level; passing the limit once as a parameter avoids that. Both need `<math.h>` and linking the math library where required.
- **`IsPrim`** in the notes has two `return` statements back to back: `return IsPrimUseRecursion(nNum, (int)sqrt(nNum));` followed by `return IsPrimUseRecursion1(nNum, 2);`. The second is unreachable dead code; only the first ever runs. Pick one implementation, as `IsPrim` above does.

The notes close with why functions exist at all: a single interface makes changes cheap, modular code is easier to reuse, and a large problem gets split into small solvable ones. Their analogy is worth keeping — designing functions is like carving a whole printing block, where each function is a fixed reusable piece, while object-oriented design is like movable type, composing small interchangeable units to meet changing requirements. Recursion is the special case where a function solves a subproblem by calling itself, and the stack is what makes that possible.
