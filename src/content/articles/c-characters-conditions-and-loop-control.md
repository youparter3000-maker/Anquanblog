---
title: "C Characters, Conditions, and Loop Control"
description: "Connect C character bytes to comparisons and control flow: short-circuit logic, switch fallthrough, loop termination, checked input, and exercises."
slug: c-characters-conditions-and-loop-control
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T16:13:23.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "ASCII Character Set, Logic, and Control Flow"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/WNhbwvoewiL6uokBpd9coVhvnLc"
    accessed: "2026-12-17"
corrections:
  - date: "2026-12-16"
    note: "Technical review corrections: UTF-16 code units and byte order, default label reachable by fallthrough, scanf input validation, verified exercise counts and ranges, UINT_MAX-based bit mask, toupper versus islower, time_t and localtime, and pattern column widths."
---

A character on screen can be a byte in memory, an integer in an arithmetic expression, or a condition that chooses a branch. C keeps these representations separate. That separation explains both why `'A'` can participate in a numeric comparison and why an unchecked `char` or a failed input conversion can send a loop in the wrong direction.

## Character sets, encodings, and escape sequences

A `character set` maps characters to numeric codes. ASCII assigns codes from 0 to 127, including control characters as well as letters, digits, punctuation and spaces. A `character encoding` specifies how those codes become bytes. These are different layers: Unicode is a character set with a numbered code for each character; UTF-8 and UTF-16 are encodings that represent those characters as bytes.

| Standard or encoding | What it covers | Byte-length point |
| --- | --- | --- |
| ASCII | English letters, digits, punctuation and control characters | One byte per ASCII code. |
| GB2312 | The character set, published in 1980 | The set assigns codes to 6,763 Chinese characters and a set of symbols. It is a character set, not an encoding; how its codes become bytes is a separate layer. |
| GBK | The character set that extends GB2312 | A superset with more Chinese characters and symbols. It is still a character set; the byte encoding commonly used for it is a two-byte encoding, with one byte for ASCII. |
| UTF-8 | Unicode, including ASCII | One to four bytes per code point; an ASCII character is one byte with the same value. |
| UTF-16 | Unicode, including ASCII | Two or four bytes per code point. An ASCII character is one UTF-16 code unit, two bytes, with one zero byte. UTF-16LE and UTF-16BE are the two byte orders. |

For example, UTF-8 `'A'` is the byte `0x41`. The UTF-16 code unit for `'A'` is `0x0041`. Stored as UTF-16LE, the bytes are `41 00`, with the low byte first; stored as UTF-16BE, they are `00 41`. Which order a machine uses depends on its byte order and on the encoding, not on the character. A UTF-16 string is not an ASCII string and cannot be passed unchanged to a narrow-string function such as `strlen`. A single ASCII character is not a C string either: `"A"` contains `'A'` followed by the terminating null character.

C's ordinary `char` holds one byte. A string literal's ordinary `char` elements normally use the execution character set, which is commonly ASCII-compatible but is not guaranteed to be ASCII by the language. Control characters can have an effect rather than appear as a glyph:

- `\r` is a carriage return. On a text terminal it commonly returns the cursor to the beginning of the line without erasing that line. It is not the same operation as `\n`.
- `\n` is the C newline character, whose numeric value in the execution character set is usually the line-feed code, 10. In text mode, an input/output library may translate it to the host's line-ending convention; `\r\n` is a common Windows text-file line ending. On a stream, `\n` does not guarantee a specific physical effect such as moving the cursor; the device decides how to display it. In source text, the physical line ending of the file is a separate matter.
- `\\` emits one backslash. To print a path-like text containing two consecutive backslashes, write four backslashes in the source string literal. A backslash is an escape introducer inside a literal; `\\\` is not a standard escape. `'\''`, `'\\'` and `'\n'` are valid character constants; `'\n'` is the line-feed code, not the two characters `\` and `n`.

Use `printf("%c\n", 'A')` to print a letter and `printf("%d\n", 'A')` to print its numeric value in an ASCII execution environment. The value 65 is an ASCII fact, not a portable property of the letter `A`. For classification, `<ctype.h>` provides functions such as `isalpha`, `isdigit` and `isspace`. Pass a character converted to `unsigned char`, or the value `EOF`; an ordinary `char` can be signed, so passing a negative byte directly is not generally valid. For instance, use `isalpha((unsigned char)c)` when `c` is an ordinary `char`.

## Comparisons, logic, and conditional selection

Relational operators compare values: `a == b`, `a != b`, `a > b`, `a < b`, `a >= b` and `a <= b`. They return `int`, not a distinct Boolean type. The expression is true when its result is nonzero and false when it is zero. `=` assigns and `==` compares; `if (n = 3)` assigns 3 and then tests it, while `if (n == 3)` tests the value already stored in `n`.

C95 and earlier have no standard `bool` type or header `<stdbool.h>`. C99 provides `bool` through `<stdbool.h>` as a macro for `_Bool`, along with `true` and `false`; `bool` is not a built-in keyword in those revisions. C23 makes `bool`, `true` and `false` keywords. `bool` is distinct from `int`; conversion to `bool` produces 0 or 1, and integer promotion of a `bool` produces an `int` value of 0 or 1. C++ also has a built-in `bool`, but that does not make it available in older C.

Logical operators combine conditions and always yield an `int` of 0 or 1:

| Expression | Result | What is evaluated |
| --- | --- | --- |
| `a && b` | 1 when both operands are nonzero; otherwise 0. | `a` first. If it is zero, `b` is not evaluated. |
| `a \|\| b` | 1 when at least one operand is nonzero; otherwise 0. | `a` first. If it is nonzero, `b` is not evaluated. |
| `!a` | 1 when `a` is zero; otherwise 0. | `a` is evaluated. |

Short-circuit evaluation is a control-flow tool, not merely an optimization. In `if (n != 0 && 100 % n == 0)`, a zero `n` skips the remainder. A pointer check and a dereference can be combined in the same way. The cost of a call or side effect on the right is paid only when the left permits it. Avoid designing a program around evaluation of the right side when the left already decides the result.

The conditional operator `?:` has three operands: `condition ? when_true : when_false`. It evaluates `condition`; if it is nonzero, it evaluates `when_true`, and otherwise `when_false`. Both expressions must be present in standard C, although only the selected one is evaluated. The overall result has a common type chosen by the two possible results. For example, `int larger = a > b ? a : b;` produces an `int`; it is not a two-step Boolean test. Conditional chains associate from right to left: `a ? x : b ? y : z` is `a ? x : (b ? y : z)`.

Bitwise operators are a different group: `&`, `|` and `^` work on bits, without short-circuiting, and do not produce a normalized 0 or 1. Precedence also matters. `a & b == 0` parses as `a & (b == 0)`. Write `(a & b) == 0` when testing whether all masked bits are zero. Similarly, `(a + b) * 2` is not `a + b * 2`.

## Branches: if and switch

Sequential execution performs one action after another. Selection chooses between alternatives. Iteration repeats an action until a condition changes or an explicit jump leaves the loop. These building blocks compose: a loop can contain a branch, and an `if` can choose whether to enter a loop.

### if, else, and the ordering of conditions

`if` tests an expression by comparing it to zero. Use `else if` for additional, mutually exclusive tests:

```c
#include <stdio.h>

int main(void)
{
    int score;
    if (scanf("%d", &score) != 1)
    {
        puts("Expected an integer.");
        return 1;
    }
    char grade = score >= 90 ? 'A' : score >= 60 ? 'B' : 'C';
    printf("Grade: %c\n", grade);
    return 0;
}
```

With `95`, `75`, `60` and `59`, the results are `A`, `B`, `B` and `C`. This version does not reject a score outside 0 to 100; adding a validity check before classification is a separate policy decision. The conditional version retains the original exercise's requirement; an equivalent `if`/`else if`/`else` chain is easier to extend with validation or an error branch. Only the first matching arm runs. Swapping the two tests would turn `95` into `B` because `95 >= 60` would match first.

### switch labels, fallthrough, and scope

`switch (expression)` selects among integer-valued cases. The controlling expression can have an integer type, including `char` or an enumeration type. A `double`, a string or a struct is not a valid controlling value. Each `case` value must be an integer constant expression and must be distinct after conversion to the promoted type of the controlling expression. A variable such as `x` or a floating-point value such as `2.0` cannot be a case label; `2` can be. `switch` does not test ranges or Boolean conditions.

The case values are labels, not a hidden chain of independent `if` tests. After jumping to a matching label, execution continues through the following statements unless something transfers control away. `break` leaves the switch; without it, the program **falls through** to the next arm's statements, even across a label that did not match. `default` is where control goes when no case matches; it can also be reached by falling through from the preceding arm if that arm has no `break`. It may be placed anywhere in the switch. At most one `default` is permitted. It is good practice to put a fallthrough marker or a comment on an intentional shared arm.

```c
#include <stdio.h>

void describe(int option)
{
    switch (option)
    {
        case 1:
            puts("start");
            break;
        case 2:
        case 3:
            puts("pause");
            break;
        default:
            puts("stop");
            break;
    }
}
```

The empty `case 2:` shares the statements below `case 3:`. By contrast, removing `break` after `puts("start")` makes option 1 print both `start` and `pause`.

Braces group declarations and statements into a block. They do **not** isolate every case from fallthrough: braces around `case 1` with no `break` still fall into `case 2`. If a declaration needs to be visible to the statements of one arm, wrap that arm's statements and declaration in braces. For example, put `{ int count = 0; ... break; }` after the label. In C before C23, a declaration cannot directly follow a label because it is not a statement; a brace-enclosed block is a statement and is valid there. Code before the first label belongs to the switch body but is skipped when control jumps to a case. Keep declarations where they are reachable on entry. `continue` does not have the same meaning as in a loop: inside a `switch` nested in a loop, it continues that enclosing loop; outside a loop it is invalid.

## Loops: while, do-while, and for

`while (condition) { ... }` tests before each pass. `do { ... } while (condition);` tests after each pass, so it runs the body at least once. The semicolon after a `do-while` condition is required. `for (init; condition; update) { ... }` is useful when initialization, the continuation test and the step belong together. `init` runs once; `condition` is tested before each pass; `update` runs after the body, before the next test. In C99 and later, an `int i` declared in `init` is scoped to the loop. Omit a clause when the surrounding structure is clearer, but `for (;;)` is an intentional infinite loop, not a shorthand for a bounded one.

`break` ends the innermost enclosing loop or switch. `continue` skips the remaining statements of the current loop pass: a `for` proceeds to its update clause, whereas a `while` rechecks its condition. Neither jumps out of two nested loops at once. In a nested loop, set an exit flag and test it in the outer loop, or package the search in a helper function and `return` from it. Ensure every loop has a termination path: a count that never changes, a wrong comparison or a failed read can repeat indefinitely.

### Guessing loop: test input before spending a turn

The note has `while` and `do-while` versions of the guessing game. The original `while` version checks the attempt count before each round and does not decrement on a correct guess; the `do-while` version checks after each round, so a correct tenth guess runs `break` before its condition is tested. A bounded version can make the attempt budget explicit and handle end of input or malformed text:

```c
#include <stdio.h>

int main(void)
{
    const int target = 56;
    int remaining = 10;
    while (remaining > 0)
    {
        int guess;
        int status = scanf("%d", &guess);
        if (status == EOF)
        {
            puts("\nInput ended before a guess was made.");
            return 1;
        }
        if (status != 1)
        {
            int c;
            do
                c = getchar();
            while (c != '\n' && c != EOF);
            puts("Enter a whole number.");
            continue;
        }
        --remaining;
        if (guess == target)
        {
            puts("Correct.");
            break;
        }
        printf("%s\n%d attempts left.\n", guess > target ? "Too high." : "Too low.", remaining);
    }
    return 0;
}
```

The sample discards the rest of a malformed line instead of immediately reading the same invalid character again. That is a practical recovery policy for a single integer per line, but it is not a full validator: `%d` accepts a numeric prefix and stops at the first character that cannot continue the number, so `55abc` consumes `55`, stores it as a guess, and spends an attempt. A number too large for `int` is undefined behavior rather than a rejection. For user input where those cases matter, read the whole line with `fgets` and parse it with `strtol`, checking `endptr` for trailing characters and `errno` against `INT_MIN` and `INT_MAX`. A valid guess uses one attempt; reaching the target ends the loop before the final remaining-attempt message. If attempts reach zero without a match, the loop ends quietly, so a separate message may be added for that case.

The original did not check the return from `scanf`. An input of `abc` assigns nothing to `nOption`, leaves the offending character unread and returns zero. A loop that repeats on the same input can run through its attempts on the same bad data. Keeping `nOption = 0` as a per-pass initial value does not fix this: assignment is not a retry. Even `do-while` does not ensure that input is read successfully. The bounded version above recovers from a malformed line, but `scanf("%d", ...)` is not a complete validator: it accepts a numeric prefix such as `55` from `55abc`, and a value outside the range of `int` is undefined behavior rather than a rejected guess. When the program must reject those inputs, read with `fgets` and convert with `strtol`, checking `endptr` and `errno` against `INT_MIN` and `INT_MAX`.

## Worked patterns and fixes to the worksheet

The worksheet contains 28 exercises, counted in this note's own review of the attachment; the numbering in the original is not consecutive, so the count depends on the attachment version. The exercises below retain representative patterns rather than reproduce every nearly identical solution. Use bounds for the input and state what happens at the endpoints; the patterns assume the stated valid domain.

| Pattern | Small result or invariant |
| --- | --- |
| Three numbers sorted with swaps | For `x = 3`, `y = 1`, `z = 2`, compare `x` with `y`, then `y` with `z`, then `x` with `y` again; swap the compared pair when it is out of order. This leaves `1, 2, 3` in `x, y, z`. The three comparisons each solve a different ordering case. |
| Nine-by-nine multiplication table | The outer row runs from 1 to 9 and the inner column stops at that row. `i * j` is a product, not a count of printed entries. |
| 1+2+3+...+20 | The sum of the integers is `20 * 21 / 2 = 210`, not a sum of factorials. The largest factorial in `1!+2!+...+20!` is `20! = 2432902008176640000`; the sum through 20 is `2561327494111820313`, which needs a wider type than a 32-bit `int`. For this instance, a `uint64_t` can hold the exact sum; the code should still check the intermediate addition before relying on it, since `uint64_t` overflow wraps. |
| Primes from 101 to 200, inclusive | Excluding 1, there are 21. A prime `p > 2` need not be tested against every integer below it: trial division only needs to reach the largest integer `d` with `d*d <= p`. Use `d <= p / d` to avoid an overflowing `d * d`. |
| GCD and LCM of positive `m` and `n` | Euclid's algorithm keeps replacing `(m, n)` with `(n, m % n)` until `n == 0`; the remaining `m` is the GCD. The LCM is `(m / g) * n`, using the GCD `g` before the original values are overwritten. That ordering also reduces intermediate products. |
| Reversing the digits of a positive number | `1233` becomes `3312`; reversing by division and remainder strips the rightmost digit and prints it first. A five-digit input including `10000` becomes `1`, printed without leading zeros. A digit count computed by repeated division avoids allocating an array of guessed size. |
| Binary representation of a decimal integer | `0` needs its own case; the division loop writes no bits for zero. `101` decimal is `1100101` in binary. For negative values, first state whether to print a minus sign with the magnitude or show a fixed-width representation; the unsigned value and bit width are different from the ordinary mathematical magnitude. |
| Cylinder volume | `V = pi * r * r * h`. With `r = 2.5` and `h = 3.5`, using `pi = 3.14` gives `68.6875`; using `acos(-1.0)` gives approximately `68.72233929727673` when printed with enough precision. `%f` requires a `double`; a `float` expression is promoted when passed to `printf`. |

### Divisibility and a loop that actually stops

The worksheet's exercise about numbers below 300 divisible by 7 or 17 also requires them to be even. Divisibility by 2 makes the union of the two classes smaller; it does not replace either test. `(x % 7 == 0 || x % 17 == 0) && x % 2 == 0` expresses the requirement, and parentheses make the grouping explicit. Use `||`, not bitwise `|`, to combine conditions; use `&&`, not `&`. The worksheet also never initializes or prints the requested sum; adding those two steps does not change which values qualify. Counting from 0, the qualifying numbers below 300 are 28 in number and sum to 4220; including 0 in the count gives 29, with the same sum.

For the included test of numbers from 100 to 1000 whose digits add to a multiple of 15, the endpoints matter: 100 is excluded and 1000 is included. Do not silently change either. For the number `159`, `1 + 5 + 9 = 15`, so it qualifies. Enumerating the range, 101 through 1000 inclusive contains 69 such numbers; if the lower bound is taken as 1, the count is 73, because 15, 30, 45, 60, 75, and 90 qualify as well. The worksheet's inner loop sums only three digits, so it misses the digit in 1000; add the remaining digit or count all the digits of each number. A count starting at zero increments only after printing an accepted number. Reset the column counter after every group, rather than tying it to the value of `i`.

### Counting terms and counting down without losing the step

For a Fibonacci sequence initialized with `1, 1`, the first 20 values are `1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765`. A loop that prints the next term on each pass needs `20 - 2 = 18` passes after printing the first two. The worksheet's `iCount = 20` prints two extra terms, 10946 and 17711. The function article states the same result for the worksheet's iterative version; that version prints exactly 20 terms, so any note saying it prints two extra terms refers to the corrected loop, not to the worksheet code. If the exercise instead means the term `F(20)` using `F(1) = F(2) = 1`, the answer is `6765`, not the 20th displayed value in a sequence initialized with zero. Define the indexing before fixing the loop bound.

### A decimal integer printed in binary

```c
#include <limits.h>
#include <stdio.h>

int main(void)
{
    int n;
    if (scanf("%d", &n) != 1)
        return 1;

    unsigned int mask = 1u;
    int width = 0;
    for (unsigned int v = UINT_MAX; v != 0; v >>= 1)
        ++width;
    mask <<= width - 1;
    do
    {
        putchar((n & mask) ? '1' : '0');
        mask >>= 1;
    } while (mask != 0);
    putchar('\n');
    return 0;
}
```

For `101`, this prints the full `unsigned int` width with leading zeros; discard leading zeros until the first `1` if a minimal representation is required. It also handles zero and shows the stored unsigned representation for a negative `int`, not a negative sign and magnitude. The width is derived from `UINT_MAX`, not from `sizeof(unsigned int) * CHAR_BIT`. The standard permits padding bits in an unsigned type, so the size in bits can be larger than the number of value bits; `UINT_MAX` is `2^n - 1` for the `n` value bits, and counting its shifts gives exactly `n`. On MSVC there are no padding bits and the two counts agree. The shift count is strictly less than the width, so the starting mask is valid. The expression `(n & mask)` converts `n` to `unsigned int` by the modulo rule; that is a value conversion, not a read of the bytes the object occupies in memory, although on a two's-complement machine the bit pattern matches. Use `%u` to print `UINT_MAX`, and `%d` for an `int`; widths and signedness must match the types. The worksheet's `long long` decimal accumulator holding binary digits is a different idea: not every binary-looking decimal numeral fits even in a 64-bit integer, and its printed digits must not be confused with a base conversion. The code above avoids that intermediate.

### Character conversion, lines, and elapsed time

For an ASCII lowercase letter, uppercase is the lowercase code minus 32. Use `<ctype.h>` instead of relying on that arithmetic for general input. Read one non-whitespace character, check it, and transform only if appropriate:

```c
#include <ctype.h>
#include <stdio.h>

int main(void)
{
    int c;
    do
        c = getchar();
    while (c != EOF && isspace((unsigned char)c));
    if (c == EOF || !islower((unsigned char)c))
        return 1;
    putchar(toupper((unsigned char)c));
    putchar('\n');
    return 0;
}
```

Skipping the leading space matters when a previous read left a newline in the stream. `%c` does not skip whitespace by itself; `" %c"` does. Avoid `%c` alone when expecting only a letter. `toupper` and `islower` are different kinds of function. `islower` is a classification predicate: it returns zero or a nonzero value, and the nonzero value is not specified as exactly 1, so do not compare it with `== 1`. `toupper` is a conversion: it returns the uppercase character, or the argument unchanged if no conversion applies. Do not use its return value as a truth test, and do not assume it returns 1 for a letter it changed.

The worksheet's `scanf("%d", &x)` followed by `%c` and then `%d` can also demonstrate the same issue: after reading an integer, the next `%c` can capture a space or newline. To inspect a line deliberately, use `fgets` and check for the terminator and the newline. Don't subtract 32 from punctuation, a digit or a character that is already uppercase; the result would not be the expected letter.

The original clock example uses `void main` and `%d` for `tm` fields. Its `time` call ignores failure, `localtime` can return a null pointer, and `tm_mon` counts from zero. Here is a complete local-time example using the fields' proper types:

```c
#include <stdio.h>
#include <time.h>

int main(void)
{
    time_t now = time(NULL);
    if (now == (time_t)-1)
    {
        puts("Could not read the clock.");
        return 1;
    }
    struct tm *t = localtime(&now);
    if (t == NULL)
    {
        puts("Could not convert the time.");
        return 1;
    }
    printf("%04d-%02d-%02d %02d:%02d:%02d\n",
           t->tm_year + 1900, t->tm_mon + 1, t->tm_mday,
           t->tm_hour, t->tm_min, t->tm_sec);
    return 0;
}
```

`time_t` is not assumed to be an `int` or `long`; the standard does not fix its epoch or its unit, only that `time` returns the current calendar time and `(time_t)-1` signals failure. On MSVC and most other systems it counts seconds since 1970-01-01, but that is a platform convention, not a portable guarantee. The `tm` fields are `int`, with the year stored as years since 1900 and the month as 0 to 11. `localtime` converts the `time_t` value into a broken-down local time and returns a pointer to a `struct tm`; it does not produce a formatted string. The `printf` call in the example is what formats the fields. Its return value can point to static storage shared with `gmtime` and `localtime` calls, and the standard function is not required to be thread-safe; copy the fields you need before calling another time-conversion function. The result does not assert which local timezone the machine uses.

### Pattern output: space and width are different

Print a fixed number of glyphs, not a fixed number of bytes, and count the visible columns from the output rather than guessing. A six-row, five-column rectangle with a single space between stars is `* * * * *`: five stars and four separators, 9 columns. If each star is printed with a three-column field, `%c` for the first and `%3c` for the next four, the line is `*  *  *  *  *` — the first star in one column, then four fields of three, for 13 columns. It is not 17. Use a visible, checkable width such as `printf(" *")` for the remaining columns, and `putchar('\n')` at the end of a line. The earlier code that chooses `%c` for column zero and `%3c` for the rest aligns lines of different lengths but adds no spaces after the last star.

For a left-aligned triangle with `r` rows, the top row has one star, each later row has one more, and the line with `r` stars uses `2*r - 1` columns if single spaces separate stars. The indentation of the right edge depends on the desired outline. For a right-aligned triangle, row `r - i` needs `r - i` indentation spaces before `i` stars; for the left-aligned version, there is no leading indentation. For a shape whose right edge should line up at the same column, the stars and the spaces must add up to the same total on every row. With single-space separators, the stars occupy `2*i - 1` columns, so a row with `i` stars needs `2*(r - i)` leading spaces to reach a common right boundary at column `2*r - 1`; one space per missing star is not enough, because each missing star also removes its following separator. A right-aligned trapezoid with a six-star top and `r` rows adds one star per row, not a fixed number of stars for all rows. A parallelogram is a rectangle whose start columns shift by one on every row. For a descending triangle with `r` stars at the top, indent `i` spaces for zero-based row `i` and print `r - i` stars. For `r = 10`, the top row has 19 visible columns and the last row has one star. Avoid indentation widths of `2 * i` when the required step is one space per row; avoid printing a row of stars with an independent count that never shrinks.

If the number of rows is read from input, validate the range before a loop uses it. An invalid negative value is not a reason to skip validation merely because it happens to make the loop execute zero times. A value too large to meet a width or memory bound should be rejected explicitly. In each pattern, separate the number of rows, the indentation and the number of stars. Those are three different loop controls.

## Check the boundary and the state

A branch proves only what its condition says. A `switch` selects a label and then obeys normal sequential execution. A `for` loop needs a reachable terminating condition and a valid update. Input is a checked operation, not an assignment that is guaranteed to succeed. For a completed exercise, try a value at each boundary, one value inside each class and a malformed line where input is involved. If a wrong answer is a multiple of a modulus, check the endpoint and the increment. If the answer is one term off, check whether the loop prints an existing term or creates the next one. That makes the source's ASCII and escape examples, Boolean conditions and flow-control patterns one connected set of contracts rather than a list of syntax rules.
