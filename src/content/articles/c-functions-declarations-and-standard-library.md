---
title: "C Functions: Declarations, Calls, and the Standard Library"
description: "How C functions are declared, called and shared across files, and how rand, time and the calls behind a shape menu are checked."
slug: c-functions-declarations-and-standard-library
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T17:21:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Functions"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/PHjwwpls3imPYEkfK4cvIyXnIg"
    accessed: "2026-12-16"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: non-void fall-off and void main, cross-file declarations and include search, exit status, srand seeding and diagnostics, corrected rejection sampling, complete menu driver with line-based input, overflow-safe CountPrimes, Gcd, Lcm, Factorial and GetFib, safe LLONG_MIN digit printing, toupper EOF handling, binary output limits, literal rounding, and verified exercise counts. Published time moved from the future-dated 2026-12-16T17:25Z to the actual publish time 2026-12-16T17:21Z."
---

A function is a named block of statements that another part of the program can call. In C, a function is not just a way to avoid pasting the same statements twice. It is the unit the compiler checks, the unit the linker resolves, and the unit a header file publishes to the rest of the program. The three ideas are separate: a definition supplies the body, a declaration tells the compiler what a call looks like, and a header shares the declaration with every source file that needs it.

## Why functions exist

The source notes give one reason: copy-pasting the same statements in several places is code redundancy (the notes call it code redundancy). Repetition hurts reading and maintenance. A function keeps the steps in one place, gives them a name, and lets each caller pass in the values that differ.

The larger benefit is that the name becomes a contract. Callers see a signature and a description of what it does, not the loop or the branch inside. A bug in that loop is fixed once. A change to the algorithm does not touch the callers, as long as the contract holds.

C functions are close to procedures in Pascal, or methods without a class: they return a value or nothing, they cannot close over the caller's local variables, and in standard C they cannot be defined inside another function.

## Defining a function

The general form is:

```
return-type name(parameter-list)
{
    statements
}
```

- The return type says what the call produces. Use `void` when nothing is returned.
- The name follows the rules for identifiers. The notes suggest PascalCase, starting every word with a capital letter, as in `DrawRectangle`. The C standard does not require this. The C library uses lowercase names such as `printf` and `strlen`; many C codebases use `snake_case`; Windows headers use Hungarian prefixes such as `iCount`. Pick the convention of the codebase you are in.
- The parameter list names the inputs and gives each a type. Each parameter is a new local variable, initialised from the argument the caller passes.
- The body is a block. A function that returns a value should reach a `return` statement that supplies one. Reaching the `}` of a non-`void` function is not a constraint violation, and the compiler is not required to reject it; but if the caller then uses the return value, the behavior is undefined. Write the `return` on every path that returns a value.

`void` in the parameter list means "no parameters". `int main(void)` is the standard way to write the entry point. `int main()` is accepted by many compilers but in C89 it means "unspecified parameters", not "none"; C23 made the empty parentheses mean the same as `(void)`. Write `(void)` and the declaration means the same thing in every revision. The notes' `Add(int a, int b);` and `void Add(int, int);` forms are declarations, covered below; as definitions they need parameter names.

A function cannot be defined inside another function. Nested definitions are a GNU C extension, not ISO C, and MSVC rejects them. A block inside a function may contain statements and declarations, and a local variable may have the same name as a parameter only in an inner block that shadows it. Put helper functions at file scope, next to the function that uses them.

### Parameters and arguments

A `parameter`, also called a formal parameter, is the name in the function's own parameter list. An `argument`, or actual parameter, is the value the caller writes in the call. In `Add(4, 6)`, `4` and `6` are arguments; in `int Add(int a, int b)`, `a` and `b` are parameters.

The notes' `Add` has the wrong return type. It declares `void Add(int a, int b)`, computes `int iResult = a + b;`, and returns nothing, so the result is thrown away. That version compiles: a `void` function that falls off its end is valid. It simply cannot deliver a sum. A version that does what the name promises is:

```c
#include <stdio.h>

int Add(int a, int b)
{
    return a + b;
}

int main(void)
{
    int sum = Add(4, 6);
    printf("%d\n", sum);
    return 0;
}
```

The call prints `10`. Inside `Add`, `a` holds a copy of `4` and `b` a copy of `6`. Assigning to `a` inside the function would not change the caller's variable. That is call by value, and it is how every argument in C is passed.

To let a function change a caller's variable, pass the address of that variable:

```c
#include <stdio.h>

void Swap(int *x, int *y)
{
    int tmp = *x;
    *x = *y;
    *y = tmp;
}

int main(void)
{
    int a = 3, b = 7;
    Swap(&a, &b);
    printf("%d %d\n", a, b);
    return 0;
}
```

The pointers are still passed by value. `Swap` receives copies of the two addresses, and writing through them reaches the caller's `a` and `b`. The output is `7 3`.

Arrays are the exception that trips people up. An array parameter is adjusted to a pointer to its first element, so `void Fill(int a[], int n)` and `void Fill(int *a, int n)` declare the same function. `sizeof a` inside the function is the size of a pointer, not the size of the caller's array, so the length has to be passed separately or the array terminated by a sentinel.

### Choosing the return type

The return type follows from what the function computes. If the function produces a value, declare that type. If it only performs an action, such as printing, declare `void`. A function that both prints and computes is usually two jobs; the notes' worksheet has several of these, and the fixes below show how to separate them.

Three cases are often mixed up. In a function declared to return `void`, reaching the closing brace is normal; there is no value to return. In `main` declared as `int main(void)`, reaching the closing brace without a `return` is equivalent to `return 0;`, a rule the standard states only for `main` when it is defined with a return type compatible with `int`. In any other non-`void` function, reaching the closing brace does not end the program and does not return 0; the standard leaves the behavior undefined if the caller uses the value. A `void main(void)` is not a standard entry point at all: the standard requires `main` to return `int`, and a hosted implementation is not obliged to accept `void main`. In every non-`void` function other than `main`, write the `return`.

## Declarations, definitions, and headers

A `definition` supplies the body:

```c
int Add(int a, int b)
{
    return a + b;
}
```

A `declaration` supplies the signature and ends with a semicolon:

```c
int Add(int a, int b);
```

The compiler needs a declaration before it sees a call. If the definition appears above the call in the same file, the definition is also the declaration, and nothing else is needed. If the definition is below the call, or in another file, the declaration must come first.

### Forward declarations

A `forward declaration` is a declaration placed above the code that calls the function:

```c
#include <stdio.h>

int Square(int x);      /* declared here */

int main(void)
{
    printf("%d\n", Square(5));
    return 0;
}

int Square(int x)       /* defined later */
{
    return x * x;
}
```

The call compiles because the compiler already knows that `Square` takes an `int` and returns an `int`. The linker fills in the address later. Parameter names in a declaration are optional; `int Square(int);` declares the same function.

If the declaration disagrees with the definition, the program is ill-formed. For example, declaring `int Square(double);` and defining `int Square(int x)` is a conflicting type error in the same file. Across files it is worse: the compiler sees only the declaration, and the linker does not have to notice. Many linkers match functions by name alone, so a mismatched declaration can link without an error and then produce wrong values at run time. The defense is a shared header: declare each function once in a header, include that header in both the file that defines the function and the files that call it, and let the compiler compare the declaration with the definition.

### Sharing a declaration between files

In a program with several source files, declarations usually live in a header with the `.h` suffix and definitions in a source file with the `.c` suffix.

```
paint.h       declarations of the drawing functions
paint.c       definitions of the drawing functions
main.c        includes paint.h and calls them
```

`paint.h` contains the signatures:

```c
#ifndef PAINT_H
#define PAINT_H

void DrawRectangle(int height);
void DrawParallelogram(int height);

#endif
```

`paint.c` includes its own header and defines the functions:

```c
#include <stdio.h>
#include "paint.h"

void DrawRectangle(int height)
{
    for (int i = 0; i < height; i++)
    {
        for (int j = 0; j < 5; j++)
        {
            if (j == 0)
                printf("%c", '*');
            else
                printf("%3c", '*');
        }
        printf("\n");
    }
}
```

`main.c` includes the same header and calls `DrawRectangle(3)`. The include guard `#ifndef PAINT_H` stops the declarations from being pasted twice if the header is reached through more than one path.

### Angle brackets and quotes

`#include <name.h>` searches a set of system include directories that the implementation chooses; `#include "name.h"` searches the directory of the current file first, then falls back to the same system directories. The notes say local files can only use quotes. That is a practical rule, not a language rule: angle brackets are not reserved for headers the implementation provides, and a compiler option can add your own directories to the angle-bracket search path. `""` is the portable way to name your own header, and a file in the same directory as the source is found with `"paint.h"`. On MSVC the two forms differ mainly in search order; other compilers may define it differently.

The notes write `#inlude`. The directive is `#include`, and the misspelling fails to compile.

Includes are nested. If `main.c` includes `a.h` and `a.h` includes `b.h`, then `main.c` sees the declarations in `b.h` as well. That is a transitive include. It works, and it is also how accidental dependencies creep in. A header that needs a type from another header should include that header itself, so every file that includes the first one gets what it needs without relying on include order.

## Kinds of functions

The notes divide functions into three groups. They are not three kinds of function in the language; they are three places a function comes from.

- **Programmer-defined functions** are the ones you write, such as `Add` or `DrawRectangle`.
- **Library functions** come from the implementation's standard library, such as `printf`, `scanf`, `rand` and `time`. Their declarations are in standard headers: `<stdio.h>`, `<stdlib.h>`, `<time.h>`.
- **The entry point** `main` is special. The implementation calls it when the program starts, and its return value becomes the exit status.

### The entry point and the exit status

`main` returns an `int` to the operating system. In the Visual Studio console this shows up as:

```
The process exited with code 0 (0x0)
```

If `main` returns `12`, the console reports `code 12 (0xc)`. The notes show `0x0` after `12`; that is wrong. The hexadecimal value in parentheses is the same number as the decimal one: `12` in decimal is `0xc` in hexadecimal. `0x0` only appears when the value is zero.

The message is printed by the debugging host, not by the C runtime. It reports the process exit status, and the status is the value `main` returned or passed to `exit`. A status of 0 does not prove the program reached the closing brace of `main`; `return 0;` in the middle, or `exit(0)` from a called function, produces the same status. A non-zero status does not prove it stopped early either; `return 12;` at the end is a normal exit that tells the caller something went wrong. A crash, a call to `abort`, or a debugger stop usually shows up as a different status or as a message about the exception, not as a normal code. `EXIT_SUCCESS` and `EXIT_FAILURE` from `<stdlib.h>` are the portable names for the two conventions. Whether the window stays open after the program ends depends on how it was started: a console window opened for a double-clicked executable closes as soon as the process exits, while a window started from an existing terminal or from the debugger stays. That is a property of the host, not of the Debug or Release configuration.

### Old-style declarations without a return type

The notes show `Add(int a, int b);` with no return type and say the default is `int`, not recommended. That is `implicit int`, a C90 feature. C99 removed it. A modern compiler rejects the declaration or warns. If a definition elsewhere says `double Add(int, int)`, the caller built from the old-style declaration expects an `int` back and reads the wrong bits, which is the mismatch the notes warn about without naming it. Always write the return type, including `void`.

## Random numbers: `rand`, `srand`, and `time`

The notes end with the standard library's random number functions, used in a grid game to place food at a random cell.

```c
#include <stdlib.h>
#include <time.h>

srand((unsigned)time(NULL));
int nRand = rand();
int nRand1 = rand();
g_ptFood.nRow = (rand() % (ROWS - 2)) + 1;
g_ptFood.nCol = (rand() % (COLS - 2)) + 1;
```

Four corrections to the notes' version:

- `srand(int)` is wrong. The prototype is `void srand(unsigned int seed);`. Passing the `time_t` result of `time(NULL)` is normal; the conversion to `unsigned int` is implicit and allowed.
- `srand(time(0))` is the same call as `srand(time(NULL))`. `time` expects a `time_t *`, and `0` is a null pointer constant, so `time(0)` passes a null pointer exactly as `time(NULL)` does. Include `<time.h>` for `time` and `<stdlib.h>` for `rand`, `srand` and `NULL`.
- The notes' example includes only `<time.h>`, then calls `srand` and `rand`. Without `<stdlib.h>` those calls have no declaration. In C99 and later calling an undeclared function is not valid C, but the diagnostic is up to the implementation: MSVC reports warning C4013 ("'srand' undefined; assuming extern returning int") at its default warning level and still builds, while other compilers may make it an error. Do not rely on the guess; include the header.
- `rand() % (ROWS - 2)` assumes `ROWS` is greater than 2. If it is not, the divisor is zero or negative and the expression is undefined or useless. The constants in the game satisfy this; a reusable function should check.

`rand` is a pseudo-random generator. It produces a deterministic sequence from a seed. Without a call to `srand`, the seed is `1` on every run, so the first `rand()` returns the same value each time the program starts. `srand` sets the seed; the same seed produces the same sequence on the same implementation. Seeding with `time(NULL)` makes the sequence usually differ between runs, but not reliably: `time` can fail and return `(time_t)-1`, two runs started in the same second get the same seed, and nothing in the standard guarantees that `time_t` counts seconds or that different `time_t` values convert to different `unsigned int` seeds. Check the result of `time` before using it, and do not assume that every distinct second yields a distinct sequence. The sequence is also predictable to anyone who knows the generator. `rand` is fine for a game's food placement and for exercises. It is not suitable for passwords, tokens, or anything an attacker must not guess; for those, the operating system provides its own interface, such as `getrandom` on Linux or `BCryptGenRandom` on Windows.

### Uniform range, not remainder

`rand() % n` is biased. `rand()` returns a value in `[0, RAND_MAX]`, and `RAND_MAX + 1` is not necessarily a multiple of `n`. When it is not, the low remainders come up more often than the high ones. For a grid of ten columns the bias is small; for a large `n` it is measurable. The portable fix is to reject values in the incomplete final block. The accepted range must be `[0, limit - 1]`, where `limit` is the largest multiple of `n` that is at most `RAND_MAX + 1`:

```c
#include <limits.h>
#include <stdlib.h>

int RandBelow(int n)
{
    if (n <= 0 || n > RAND_MAX + 1)
        return -1;   /* invalid range; the caller must check */
    if (n == 1)
        return 0;
    int limit = (RAND_MAX / n + 1) * n;   /* largest multiple of n not above RAND_MAX + 1 */
    int r;
    do
    {
        r = rand();
    } while (r >= limit);
    return r % n;
}
```

The rejection condition is `r >= limit`, not `r > limit`. With `r > limit`, the value `r == limit` is accepted, which is one sample too many in remainder 0 and brings the bias back. The expression `RAND_MAX / n + 1` is at most `RAND_MAX + 1`, so `limit` is the largest multiple of `n` not above `RAND_MAX + 1`. For `n == 1`, `limit` would be `RAND_MAX + 1`, which overflows `int` when `RAND_MAX == INT_MAX`, so the function returns `0` for that case first. With the corrected bound, every remainder 0 through `n - 1` has the same number of accepted samples. This removes the bias that the remainder mapping introduces; it does not make `rand` a good generator, and the output is still predictable.

For a game, `rand() % n` is acceptable. The bias is small and the game does not care. It matters when the range is large or the result is used for a simulation, where a small skew changes the answer.

## From the worksheet: wrapping the loop exercises

The attached worksheet is a set of loop exercises from the previous lesson, each wrapped in a function. The wrapping is the point: the same logic that ran inline now has a name, a parameter list, and a return type. Several of the wrappers also show where the split between computing and printing is still blurred.

### The menu-driven shape program

The first exercise turns five pattern printers into functions and adds a menu. The shape functions themselves are correct, if idiosyncratic. `DrawRectangle(height)` prints `height` rows of five asterisks with `%3c`, and the parallelogram, triangle, inverted triangle and trapezoid each add their own spacing. The problems are in the driver.

`CommonDraw` is declared `static void` and reads the height into the global `iRowNumber`:

```c
int iRowNumber = 0;

static void CommonDraw()
{
    printf("Enter the number of rows to print: ");
    scanf("%d", &iRowNumber);
}
```

The global exists only so that `CommonDraw` can hand the height to the shape function. Passing it as a return value, or reading it in `main` and passing it to the shape function, removes the global and the hidden dependency on call order.

The menu loop has two exits. `case 6` prints a message and breaks out of the `switch`, not the loop, so the loop relies on the check after the `switch`:

```c
if (iOrderNumber >= 6) {
    break;
}
```

That check also ends the program when the user types `7`, `99` or any other value above 6, which the `default` branch was meant to handle as an unknown option. And `scanf("%d", &iOrderNumber)` ignores its return value. Typing a letter leaves the letter in the input buffer, `scanf` returns `0`, `iOrderNumber` keeps its old value, and the loop repeats the previous action forever.

A version that separates the menu, the input check and the drawing. The five drawing functions are the ones from the worksheet and are not repeated here; compile this file together with their definitions (or with stubs) or the linker will report unresolved externals such as `LNK2019`:

```c
#include <stdio.h>

void DrawRectangle(int height);
void DrawParallelogram(int height);
void DrawIsoTriangle(int height);
void DrawRevIsoTriangle(int height);
void DrawIsoTrape(int height);

void PrintMenu(void)
{
    printf("\n1. rectangle   2. parallelogram\n"
           "3. triangle    4. inverted triangle\n"
           "5. trapezoid   0. quit\n"
           "Choose: ");
}

int ReadInt(const char *prompt, int *out)
{
    int value;
    printf("%s", prompt);
    fflush(stdout);
    if (scanf("%d", &value) != 1)
    {
        int ch;
        while ((ch = getchar()) != '\n' && ch != EOF) { }
        return 0;
    }
    *out = value;
    return 1;
}

int PrintShape(int shape, int height)
{
    switch (shape)
    {
        case 1: DrawRectangle(height); break;
        case 2: DrawParallelogram(height); break;
        case 3: DrawIsoTriangle(height); break;
        case 4: DrawRevIsoTriangle(height); break;
        case 5: DrawIsoTrape(height); break;
        default: return 0;
    }
    return 1;
}

int main(void)
{
    int shape;
    for (;;)
    {
        int height;
        PrintMenu();
        if (!ReadInt("", &shape))
            break;
        if (shape == 0)
            break;
        if (shape < 1 || shape > 5)
        {
            printf("Unknown choice.\n");
            continue;
        }
        if (!ReadInt("Height: ", &height) || height < 1 || height > 30)
        {
            printf("Height must be 1..30.\n");
            continue;
        }
        PrintShape(shape, height);
    }
    return 0;
}
```

`PrintMenu` returns `void` because its result is never used; a function that only prints has nothing to return. An earlier version made it return `int` and called it in the `while` condition with the comma operator, `while (PrintMenu(), ReadInt("", &shape))`. That works, and the comma operator does not require both operands to be `int`; it evaluates the left side, discards it, and yields the right side. But it hides two steps in one condition. The `for (;;)` loop above runs the menu unconditionally, stops when `ReadInt` reports end of input or a failed read, and stops on `shape == 0`.

`ReadInt` is the weak point, and it is worth replacing rather than patching. It returns `0` both when `scanf` fails to convert and at end of input, so a malformed line quits the program just like `0` does. It relies on `scanf("%d", ...)`, which is not a line validator:

- `55abc` is accepted as `55`; the height is set and `abc` stays in the stream for the next read.
- A number outside the range of `int` is undefined behavior, not a rejected value. No check after `scanf` can recover from it.
- On end of input the loop breaks without printing anything, which looks the same as a failed read unless you check `feof(stdin)`.

A line reader with `fgets` and `strtol` fixes all three. It reads a whole line, converts with range and trailing-character checks, and reports end of input separately from bad input:

```c
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>

/* Returns 1 and stores a number, 0 for a bad line, -1 at end of input. */
int ReadInt(const char *prompt, int *out)
{
    char line[128];
    printf("%s", prompt);
    fflush(stdout);
    if (fgets(line, sizeof line, stdin) == NULL)
        return -1;
    errno = 0;
    char *end;
    long value = strtol(line, &end, 10);
    if (end == line)
        return 0;
    while (*end == ' ' || *end == '\t' || *end == '\n' || *end == '\r')
        end++;
    if (*end != '\0')
        return 0;
    if (errno == ERANGE || value < INT_MIN || value > INT_MAX)
        return 0;
    *out = (int)value;
    return 1;
}
```

Two limits of this version remain, and both are visible in the code. A line longer than `127` characters is split: `fgets` stores the first `127` characters without the newline, the rest of the line is read as the next input, and a long numeric line is rejected as a bad line rather than silently truncated, so the leftovers are then rejected one after another until the newline is reached. And `strtol` accepts a leading `+` or `-` and leading spaces, so ` 5` is valid and `-3` reaches the range check that rejects it as a height. With this reader the menu loop handles the three outcomes separately. The `switch` is the same `PrintShape` call as above, written out here so the loop is complete:

```c
int status;
for (;;)
{
    int height;
    PrintMenu();
    status = ReadInt("", &shape);
    if (status == -1)
        break;                      /* end of input */
    if (status == 0)
    {
        printf("Not a number.\n");
        continue;                   /* bad line: ask again */
    }
    if (shape == 0)
        break;
    if (shape < 1 || shape > 5)
    {
        printf("Unknown choice.\n");
        continue;
    }
    status = ReadInt("Height: ", &height);
    if (status == -1)
        break;
    if (status == 0 || height < 1 || height > 30)
    {
        printf("Height must be a whole number from 1 to 30.\n");
        continue;
    }
    switch (shape)
    {
        case 1: DrawRectangle(height); break;
        case 2: DrawParallelogram(height); break;
        case 3: DrawIsoTriangle(height); break;
        case 4: DrawRevIsoTriangle(height); break;
        case 5: DrawIsoTrape(height); break;
    }
}
```

Now `abc` prints a message and shows the menu again, `0` quits, and end of input quits without printing an error. `55abc` is rejected as a bad line instead of being taken as `55`.

The drawing functions are the five from the worksheet. `PrintShape` returns `0` for an unknown shape so the caller can tell; `main` has already filtered the choices, so the return value is ignored here.

### Sorting three numbers

`ThirdNumSort` sorts `iX`, `iY`, `iZ` into local copies with three compare-and-swap steps, then prints the result. The algorithm is correct: compare the first two, then the last two, then the first two again. It is the same network used by `sort3` in many libraries.

The function is named "sort" but returns nothing. A caller cannot use the sorted values. Either return them through pointers, or return the middle value if that is all the caller needs:

```c
void Sort3(int *a, int *b, int *c)
{
    if (*a > *b) { int t = *a; *a = *b; *b = t; }
    if (*b > *c) { int t = *b; *b = *c; *c = t; }
    if (*a > *b) { int t = *a; *a = *b; *b = t; }
}
```

`Sort3(&x, &y, &z)` leaves `x <= y <= z`.

### Primes, scores, and grades

`OneHunToTwoHunOut` counts primes between 101 and 200 and prints each one. The loop tests divisors from `2` to `i - 1` and treats `j == i` as "no divisor found". It works, because a prime `i` leaves the loop with `j == i`, and it is slow for large `i`. `IsPrime` and `CountPrimes` separate the test from the counting:

```c
int IsPrime(int n)
{
    if (n < 2) return 0;
    for (int d = 2; d <= n / d; d++)
        if (n % d == 0) return 0;
    return 1;
}

int CountPrimes(int lo, int hi)
{
    int count = 0;
    if (lo > hi)
        return 0;
    for (int n = lo; ; n++)
    {
        if (IsPrime(n))
        {
            printf("prime: %d\n", n);
            count++;
        }
        if (n == hi)
            break;   /* stop before n++ can overflow */
    }
    printf("count: %d\n", count);
    return count;
}
```

`d <= n / d` avoids the overflow of `d * d <= n` and stops at the square root. The loop tests `n == hi` before the increment, so `hi == INT_MAX` does not overflow `n++`; the naive `for (int n = lo; n <= hi; n++)` would increment `INT_MAX` on its last pass. `CountPrimes(101, 200)` returns `21`; `CountPrimes(2, 100)` returns `25`. The worksheet's `LessOneHunOut` starts at `1`, where the trial-division test gives `j == i` for `i == 1` as well, so it prints `1` as a prime. `IsPrime` returns `0` for anything below `2`.

`DisplayStuScore` maps a score to a letter with an `if`/`else if`/`else` chain. It prints instead of returning the letter, so the caller cannot store or compare the grade. `char GradeOf(int score)` returning `'A'`, `'B'` or `'C'` is the reusable form. As written, it also accepts a score above 100 as `A` and a negative score as `C`; validation is the caller's job.

### GCD, LCM, factorials, digits

`GetMaxAndMinNum` finds the greatest common divisor by counting down from the smaller number and the least common multiple by counting up from the larger. Both loops always terminate for positive inputs, and both are slow: for coprime inputs the LCM loop runs about `a * b` times. For `10007` and `10009`, which are both prime, the worksheet's LCM loop starts at the larger and checks every integer up to the product, so it runs 100,150,055 iterations before it accepts 100,160,063; that iteration count is not the LCM itself. Euclid's algorithm finds the same LCM in four steps. Called as `Lcm(10007, 10009)`, the steps are: `Gcd(10007, 10009)` gives `10007 % 10009 = 10007`, then `10009 % 10007 = 2`, then `10007 % 2 = 1`, then `2 % 1 = 0`, so `g = 1`; `q = 10007 / 1`, `m = 10009`, and the result is `10007 * 10009 = 100160063`. The replacements are:

```c
#include <limits.h>

int Gcd(int a, int b)
{
    if (a == INT_MIN || b == INT_MIN)
        return -1;   /* magnitude not representable as int */
    a = a < 0 ? -a : a;
    b = b < 0 ? -b : b;
    while (b != 0)
    {
        int r = a % b;
        a = b;
        b = r;
    }
    return a;
}

int Lcm(int a, int b)
{
    if (a == 0 || b == 0) return 0;
    int g = Gcd(a, b);
    if (g <= 0) return -1;
    int q = a / g;
    int m = b < 0 ? -b : b;   /* |b|; -INT_MIN would overflow, so handle INT_MIN separately */
    if (b == INT_MIN)
    {
        /* only possible when |a| <= 2 and g divides it; the result is 0 for a == 0 (handled) or INT_MIN for |a| == 1 */
        return (a == 1 || a == -1) ? INT_MIN : -1;
    }
    if (q < 0) q = -q;
    if (q > INT_MAX / m)
        return -1;
    return q * m;
}
```

`Gcd(12, 18)` is `6` and `Lcm(12, 18)` is `36`. Dividing before multiplying keeps the intermediate value small. Three edge cases need the checks above. `Gcd` takes the magnitude of a negative argument with `-a`, which overflows for `INT_MIN`, the one `int` with no positive counterpart; the function returns -1 rather than computing it. `Lcm` computes `(a / g) * b` in `int`, so a product above `INT_MAX` is signed overflow, which is undefined behavior. A negative argument also gives a negative LCM with the plain formula: `Lcm(-12, 18)` is `-36`, not `36`. The version above works with the absolute values of both arguments, so it returns the nonnegative least common multiple: `Lcm(-12, 18)` is `36`. `|a / g|` is at most `INT_MAX`, so `q` is safe to negate. The check against `INT_MAX / |b|` rejects the products that would overflow, and the sentinel `-1` tells the caller to treat the result as invalid. `b == INT_MIN` is the one case where `|b|` itself does not fit in `int`; the only results that fit are `INT_MIN` itself, when `|a|` is 1, or 0 when `a` is 0, which the first line already returned. `Gcd(0, 5)` returns `5` and `Lcm(0, 5)` returns `0`, which is the usual convention. The worksheet's version divides by `iMin` and `iMax` without checking for zero; with a zero argument its divisor search never succeeds, and the loop's behavior depends on the code's exact form rather than on a defined division by zero.

`GetFactorial` is wrong in two places. It starts `sum` at `1` and loops from `i = 0`, so the first iteration multiplies by zero and the result is always `0`. The corrected version is:

```c
long long Factorial(int n)
{
    if (n < 0)
        return -1;   /* invalid; factorial is defined for n >= 0 */
    long long product = 1;
    for (int i = 2; i <= n; i++)
    {
        if (product > LLONG_MAX / i)
            return -1;   /* would overflow long long */
        product *= i;
    }
    return product;
}

long long FactorialSum(int n)
{
    if (n < 0)
        return -1;
    long long sum = 0;
    for (int i = 1; i <= n; i++)
    {
        long long f = Factorial(i);
        if (f < 0 || sum > LLONG_MAX - f)
            return -1;
        sum += f;
    }
    return sum;
}
```

`Factorial(10)` is `3628800`. `Factorial(20)` is `2432902008176640000`, and the sum `1! + 2! + ... + 20!` is `2561327494111820313`. Both fit in a 64-bit `long long`, which is the widest standard integer type on MSVC; `21!` is `51090942171709440000`, which exceeds `LLONG_MAX`, and so does the sum through 21. The checks stop before that, instead of letting signed overflow happen. `Factorial(0)` is `1` by convention, and the loop returns `1` for `n = 0`. The original without the checks returns `1` for `Factorial(-1)` as well, which is not a factorial; the guard makes a negative argument an error.

`DisplayNumDigitNum` counts the digits of a number and then prints them one by one. Its counting loop divides by ten until the value reaches zero, which gives the wrong answer for `0` (one digit, but the loop reports zero iterations and then prints nothing). A `do`/`while` loop counts `0` as one digit. Printing digits from the left is naturally recursive:

```c
#include <limits.h>
#include <stdio.h>

int DigitCount(long long n)
{
    int count = 0;
    do { count++; n /= 10; } while (n != 0);
    return count;
}

void PrintDigits(long long n)
{
    if (n < 0) { putchar('-'); n = -n; }
    if (n >= 10) PrintDigits(n / 10);
    printf("%d ", (int)(n % 10));
}
```

`DigitCount(1234)` is `4`, `DigitCount(0)` is `1`, and `PrintDigits(1234)` prints `1 2 3 4`. The recursion depth is the number of digits, which is small. One input breaks the negation: `LLONG_MIN`, the most negative `long long`, has no positive counterpart, so `-n` overflows. For that one value, print the minus sign and recurse on the digits of the magnitude without negating: `-(n / 10)` and `-(n % 10)` are both representable, so `PrintDigits(-(n / 10)); printf("%d ", (int)-(n % 10));` handles it. The same issue applies to `DigitCount(LLONG_MIN)` only if the loop depends on a negated copy; the version above divides directly and is safe.

### Case conversion, binary output, and the cylinder

`LowLetterToUper` computes `cLow - 32`. That works for ASCII lowercase letters on an ASCII-compatible implementation, because `'a'` is 97 and `'A'` is 65. It does not check the input: `'A'` becomes `'!'`, and `'z'` is fine only because it is lowercase. `<ctype.h>` provides `toupper`, which returns the argument unchanged when it is not a lowercase letter:

```c
#include <ctype.h>
#include <stdio.h>

void ToUpperPrint(int c)
{
    printf("upper: %c\n", (char)toupper((unsigned char)c));
}
```

`toupper` takes an `int` that is either `EOF` or a value representable as an `unsigned char`. Passing a `char` directly is undefined for negative values on platforms where `char` is signed, so the cast to `unsigned char` matters. The parameter is an `int` so that a `getchar` result can be passed straight through: `EOF` stays `EOF`, and `toupper` returns it unchanged. Narrowing `c` to `char` before calling `toupper` would be wrong twice over: on a platform where `char` is signed, `EOF` would become a negative `char` that is not a valid input, and on a platform where `char` is unsigned, `EOF` would turn into `255` and lose the distinction from a real byte.

`DecToBit` converts a decimal number to binary by building a decimal-looking number with `long long`, one digit at a time. It works for small inputs and overflows for larger ones. The binary digits of `1024` are `10000000000`, which still fits in a 64-bit `long long` as a decimal number (the limit is `9223372036854775807`); the method keeps working while the binary string is short enough to stay under that limit. `524288` has binary form `10000000000000000000`, 10,000,000,000,000,000,000, which exceeds `LLONG_MAX` and overflows the accumulator. Printing binary digits directly avoids the intermediate value entirely:

```c
void PrintBinary(unsigned int n)
{
    if (n > 1) PrintBinary(n / 2);
    putchar('0' + (int)(n % 2));
}
```

`PrintBinary(10)` prints `1010`, and `PrintBinary(0)` prints `0`. The parameter is `unsigned` so that the full range of `unsigned int` is accepted and the recursion only ever sees non-negative values.

`CalCylinderVolume` uses `float` and `3.14f`:

```c
void CalCylinderVolume(float fR, float fHeight)
{
    float fPI = 3.14f;
    float fSqua = fPI * (fR * fR);
    float fSqua1 = fSqua * fHeight;
    printf("The cylinder volume is: %f", fSqua1);
}
```

With `r = 2.5` and `h = 3.5` this prints `68.687500`. Replacing `3.14f` with a more accurate pi gives `68.722343` in `float` and `68.722339` in `double`. The gap is in `3.14` versus `3.14159...`, not in `float` versus `double`: `float` holds about seven significant digits, which is enough for the constant's first six decimals but not for the full value. For a formula like this, use `double` throughout and a constant with enough digits. The literal `3.14159265358979323846` is a `double` literal, and it is rounded to the nearest value that a `double` can represent; it is not stored exactly, because pi is irrational and no finite binary value equals it. `M_PI` is not in standard C; define the constant yourself or use `acos(-1.0)`.

### Multiples, digit sums, and Fibonacci

`DisplayThirdSevTotalSum` sums numbers below 300 that are divisible by 7 or 17 and also even. The loop starts at `0`, so it includes zero, which contributes nothing to the sum but prints. Counting from `1`, there are 28 such numbers and their sum is `4220`; including zero in the count gives 29, with the same sum. The worksheet's line-break counter uses `if (iLineCount > 4)` after the increment, so the first line holds six numbers and later lines five. That layout follows from the counter's initial value and its reset:

```c
int iLineCount = 1;
for (int i = 0; i < 300; i++)
{
    if (i % 7 == 0 || i % 17 == 0)
    {
        if (i % 2 == 0)
        {
            printf("%4d", i);
            iLineCount++;
            if (iLineCount > 4)
            {
                printf("\n");
                iLineCount = 0;
            }
        }
    }
}
```

The counter starts at `1`, is incremented after each printed number, and the break test runs after the increment. On the first line the values 2, 3, 4, 5, 6 trigger the break at the sixth number, and the counter is reset to `0` for the next group, where the values 1 through 5 break at the fifth. `if (++iLineCount % 5 == 0)` breaks after every fifth number on every line and needs no special first-line rule; resetting the counter after each break keeps the groups aligned. The condition `((i % 7 == 0) || (i % 17 == 0)) && i % 2 == 0` also lets in multiples of 14 and 34 and of 238, which are both; that is the stated rule, not a bug, but it is why the count is 29 rather than the number of multiples of 7 or 17 alone.

`DisplayDivFif` prints three-digit numbers whose digit sum is a multiple of 15. The name suggests divisibility, but the test is on the sum of the digits: `159` qualifies because `1 + 5 + 9 = 15`, not because `159` is divisible by 15. The function also returns nothing; returning the count makes it testable. There are `69` such numbers from `101` to `1000` inclusive, and `73` from `1` to `1000`; the first range excludes the two-digit multiples of 15 from 15 to 90.

`GetTwoTenFab` prints the first 20 Fibonacci numbers iteratively. It prints the first two outside the loop and then 18 more, so the output has 20 values and ends with `6765`. The earlier characters article mentions the worksheet printing two extra terms; that refers to a corrected loop bound, not to the worksheet code, which prints exactly 20. The recursive version is the exercise's actual request:

```c
int GetFib(int n)
{
    if (n < 1 || n > 46)
        return -1;   /* invalid input, or result would overflow int */
    if (n == 1 || n == 2)
        return 1;
    return GetFib(n - 1) + GetFib(n - 2);
}
```

`GetFib(20)` returns `6765`. Without the range check, `n <= 0` never reaches a base case and recurses indefinitely until the stack overflows, and `n >= 47` overflows a 32-bit `int`, since `F(47) = 2971215073` exceeds `INT_MAX`. The function is also slow: the naive recursion recomputes the same values many times, and the number of calls grows exponentially. `GetFib(20)` makes 13,529 calls, counting the initial one; `GetFib(40)` returns `102334155` after 204,668,309 calls. Calling it 20 times to print the first 20 terms multiplies that cost. For Fibonacci, the iterative loop is the right tool; recursion is the exercise, not the efficient solution. Memoisation or a loop with two variables removes the repeated work.

### A shared limitation: printing inside the computation

Many worksheet functions compute and print in one body. That is fine for a homework exercise with a fixed output format. It makes the functions hard to reuse: a caller that wants the value has to capture the printed text, and a caller that wants a different format has to change the function. The pattern to aim for is a function that returns the result and lets the caller decide what to print. `IsPrime`, `Gcd`, `Factorial`, `DigitCount` and `GetFib` above all follow it. `OneHunToTwoHunOut` and `CountPrimes` still print every prime as they go; a `CountPrimes` that only counts, with printing left to a separate `PrintPrimes`, would be easier to test.

## Check what the compiler sees

- Put a prototype above every call whose definition comes later, and include `<stdlib.h>` and `<time.h>` for the library functions you use.
- Write the return type on every function. `void` for actions, the computed type for values.
- Pass the length with an array; `sizeof` inside the function measures the pointer.
- Check `scanf`'s return value. For interactive input, read whole lines with `fgets` and convert with `strtol`, which can reject out-of-range numbers and trailing characters.
- `srand` takes `unsigned int`. Seed it once, from `time(NULL)` for a game, and do not use `rand` for secrets.
- When a function both prints and computes, split it. The value-returning half is the one worth keeping.
