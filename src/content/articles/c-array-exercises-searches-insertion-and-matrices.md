---
title: "Array Exercises: Searches, Insertion, and Matrix Operations"
description: "Checked fixes to array worksheet programs: reverse printing, averages, top three, insertion into a sorted array, search loops, and two-dimensional matrix tasks."
slug: c-array-exercises-searches-insertion-and-matrices
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-16T17:33:00.000Z"
updatedAt: "2026-12-20T09:06:55.000Z"
timeZone: "Asia/Shanghai"
sources:
  - title: "Arrays"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/BtpnwZrLuipyV7kSU69cjEXMnSb"
    accessed: "2026-12-17"
corrections: []
---

The array worksheet has 22 numbered programs; the numbering skips 19, so the last is 20, 21, 22 after 18. The first half works on a ten-element one-dimensional array: sorting, sums, averages, maxima and minima, a search, and an insertion into a sorted array. The second half works on small two-dimensional matrices: printing as a table, transposition, maximum and minimum, per-column minima, and the main diagonal. Most of the programs are correct. The ones that are not fail in a small number of recurring ways: a loop that stops one step early, an average computed in integer arithmetic, a prime test that counts 1 as prime, and a loop with no exit condition.

The layout and parameter rules these programs rely on are in the companion article on C arrays. This article takes each program in turn and shows the corrected version.

## One-dimensional array exercises

### Sorting in both directions

Exercises 1 and 2 sort ten input integers in ascending and descending order. Both use bubble sort, the same algorithm as the notes' `ArraySort`. The ascending version is correct. The descending version differs only in the comparison, `iArry[j] < iArry[j + 1]`, which moves the larger value forward. Both are in place, so the caller sees the sorted array without a return value. For ten elements each makes 45 comparisons.

The program around the function is the same for both: read ten integers with `scanf` (checking that it returns 1 each time), call the function, print the result. The loop `for (int i = 0; i < 10; i++)` and the matching print loop are all that the worksheet leaves out.

### Reverse printing

Exercise 3 stores `2, 4, 6, ..., 20` and prints the array backwards. The worksheet loop is:

```c
for (int i = 9; i > 0; i--)
{
    printf("%4d", iArray1[i]);
}
```

The condition `i > 0` stops before index 0, so the last value printed is `iArray1[1]`, which is 4, and `2` is never printed. The intended output is ten numbers from 20 down to 2. The fix is `i >= 0`, or the equivalent `for (int i = 9; i >= 0; i--)`. The loop then ends at `i = -1`; `i` is a signed `int`, so the test is well defined.

### Sum, average, and maximum and minimum

Exercise 4 sums the array with a loop and is correct. Exercise 5 computes the average with `return iSum / length;` and returns an `int`. Integer division discards the fraction: the average of `1, 2, 3, 4` is 2.5, but `10 / 4` is 2. An `int` return type cannot represent 2.5 at all. The average should be a `double`:

```c
double ArrayAllElementsAvg(const int iArry[], int length)
{
    if (length <= 0)
        return 0.0;
    long long sum = 0;
    for (int i = 0; i < length; i++)
        sum += iArry[i];
    return (double)sum / length;
}
```

The cast to `double` happens before the division, so the division is floating point. The sum is accumulated in `long long` because ten `int` values near `INT_MAX` would overflow an `int` sum: the sum of ten copies of `2147483647` is `21474836470`, which exceeds `INT_MAX` but fits in `long long`. The original `iSum += iArry[i]` is signed overflow, which is undefined behavior, for such input.

Exercises 6 and 7 find the maximum and minimum by starting with the first element and comparing the rest. Both are correct for a non-empty array. The functions read `iArry[0]` before the loop, so they assume `length >= 1`; for an empty array they read an element that does not exist. A guard `if (length <= 0) return 0;` at the top makes the assumption explicit. The `const` on the parameter tells the caller that the array is only read.

### The largest and smallest three

Exercises 8 and 9 try to put the three largest (or smallest) values in sorted order at the front of the array using three passes of an adjacent-swap loop. The descending version is:

```c
for (int i = 0; i < 3; i++)
{
    for (int j = length - i - 1; j > 0; j--)
    {
        if (iArry[j] > iArry[j - 1])
        {
            iTemp = iArry[j];
            iArry[j] = iArry[j - 1];
            iArry[j - 1] = iTemp;
        }
    }
}
```

The inner loop runs backward from `length - i - 1` to index 1. In bubble sort, the end of the array is where the first pass's largest value settles, so the loop should skip that position on the next pass, not start there. The worksheet starts there. On the second pass the loop begins at `length - 2`, the position that already holds the largest value, compares it with its neighbor, and moves it again if the neighbor is larger; on the third pass the two settled positions are back in play. The result is not a sorted prefix. On input `{3, 9, 1, 7, 5, 2, 8, 6, 4, 0}` the worksheet's function leaves `9 8 7 3 6 1 5 2 4 0`: the three largest are at the front, in descending order, but the rest of the array is scrambled for no reason. On an already ascending input `{1, 2, ..., 10}` it leaves `10 8 6 1 2 3 4 5 7 9`, which does not even have the three largest at the front: `9` is missing from the first three. The version below scans the unsorted part from the front and moves the largest to the end of that part, as a full bubble sort does, and stops after three passes:

```c
void ArrayTopThreeDesc(int iArry[], int length)
{
    if (length < 0)
        return;
    int passes = length < 3 ? length : 3;
    for (int i = 0; i < passes; i++)
    {
        for (int j = 1; j < length - i; j++)
        {
            if (iArry[j] > iArry[j - 1])
            {
                int iTemp = iArry[j];
                iArry[j] = iArry[j - 1];
                iArry[j - 1] = iTemp;
            }
        }
    }
}
```

After three passes the last three positions hold the three largest values in descending order, with the largest at the end, and the front of the array holds the rest in the order the passes left them. The function is a partial bubble sort. To have the three largest at the front, sort fully and read the last three elements, or keep the same loop with the comparison reversed (`iArry[j] < iArry[j - 1]`), which moves the three smallest to the end and leaves the three largest at the front. The smallest-three version, exercise 9, is the same code with the comparison reversed and settles the three smallest at the end. The simplest formulation that makes the intent obvious is to sort the whole array with `ArraySort` from the notes and print the first three or the last three elements. For ten elements the extra cost is negligible.

The `passes` bound also protects small arrays. With `length` equal to 2, three passes would run, and for `i = 2` the inner loop bound `length - i` is `0`, so the loop does not execute; the code is still correct, and the `passes` limit states the intent.

### Elements above the average

Exercise 10 prints the elements greater than the average. It calls the integer-average function from exercise 5, so it compares against the truncated average. For integer data the truncated average is never larger than the true one, so no element that is above the true average is missed. The difference is in which equal-looking cases are printed: with `{1, 2, 2, 5}` the average is 2.5 and the truncated value is 2, so an element equal to 2 is still not greater than 2, and 5 is printed either way; with `{1, 2, 3}` the average is 2 and the truncated value is 2, the same. A case where the two differ needs the truncated average to fall strictly between two integers while an element equals the true average; for integers the true average is either an integer, equal to the truncation, or lies strictly between two integers, where no element can equal it. The integer version therefore gives the same set of elements for integer data. It is still worth using the `double` average so the function does not depend on that argument, and so it works on an array of `double`.

### Primes in the array

Exercise 11 prints the prime numbers in the array. Its test has a special case for `1`:

```c
if (iArEle == 1)
{
    printf("%4d", iArEle);
}

for (j = 2; j < iArEle; j++)
{
    if (iArEle % j == 0)
    {
        break;
    }
}

if (j == iArEle)
{
    printf("%4d", iArEle);
}
```

The special case prints `1` as a prime. The loop that follows does not print it again, because `j` starts at 2 and `2 < 1` is false, so `j == iArEle` is false; the number is printed once, wrongly. One is not prime. The loop also misclassifies other values:

- `1` is printed by the special case, and `2` is accepted by the loop because `2 < 2` is false and `j == 2`. The special case for `1` is the error.
- `0` and negative values: for `0`, `j = 2 < 0` is false and `j == 0` is false, so nothing is printed; for a negative value, `j == iArEle` is false, so nothing is printed. These are accidentally right.
- `INT_MAX` is accepted as prime after a loop of about 2.1 billion divisions. It happens to be prime, so the answer is right, but the cost is the worst case of trial division. A `const` array of values up to a few million is the realistic domain.

The corrected test is the one from the functions article, with the divisor bound `d <= n / d` so that `d * d` cannot overflow:

```c
int IsPrime(int n)
{
    if (n < 2)
        return 0;
    for (int d = 2; d <= n / d; d++)
        if (n % d == 0)
            return 0;
    return 1;
}

void PrintArrayPrimes(const int iArry[], int length)
{
    for (int i = 0; i < length; i++)
        if (IsPrime(iArry[i]))
            printf("%4d", iArry[i]);
}
```

`IsPrime(2)` returns 1 because the loop does not run; `IsPrime(1)` returns 0 at the first line. The function returns a value, so a caller can count the primes or test a value without printing.

### Average after dropping the highest and lowest score

Exercise 12 reads ten floating-point scores into `float fArray[10]`, finds the maximum and minimum, subtracts both from the sum and divides by 8, printing one decimal. The program is correct for its intended input, with three weaknesses:

- The prompt says "10 integers" while the array is `float` and the input uses `%f`. The prompt should say scores; `%f` accepts both `12` and `12.5`.
- `scanf` is not checked. If the user types a letter, `scanf` returns 0, the element keeps its previous value (indeterminate for a local array), and the next call reads the same letter again; every remaining element is garbage. Check `if (scanf("%f", &fArray[index]) != 1)` and stop or discard the bad input.
- Dropping the highest and lowest by value subtracts both from the sum, which is right even when the maximum or minimum occurs more than once. Finding them by index and removing one occurrence each would give the same result; the value approach is simpler.

Summing in `float` for ten scores of moderate size is fine. A `double` accumulator costs nothing and avoids the accumulation error when scores are large. The print format `%.1f` with a `double` argument is correct because `float` arguments are promoted to `double` in a variadic call.

### Searching the array

Exercises 13 and 15 are the same program with two different array sources. `IsContainNum` returns the index of the first element equal to `iX`, or `-1` when there is none. That function is correct. The problem is the driver:

```c
while (1)
{
    printf("Enter the guessed number x: ");
    int iX;
    scanf("%d", &iX);
    int iAlen = sizeof(iArray) / sizeof(iArray[0]);
    int iContain = IsContainNum(iArray, iAlen, iX);
    if (iContain < 0)
        printf("Number not found: -1\n");
    else
        printf("Number found at index: %d\n", iContain);
}
```

`while (1)` never ends. The program can only be stopped by closing the console. Worse, when `scanf` fails, for example on a letter or at end of input, `iX` is not assigned, keeps its previous value or is indeterminate, and the loop repeats the same search forever, printing the same answer. Exercise 13's input loop for the ten array elements has the same unchecked `scanf`.

The loop should end on a sentinel value or on end of input, and the read must be checked. With the menu reader from the functions article, which returns 1 for a number, 0 for a bad line and -1 at end of input:

```c
for (;;)
{
    int iX;
    int status = ReadInt("x (-1 to quit): ", &iX);
    if (status == -1 || iX == -1)
        break;
    if (status == 0)
    {
        printf("Not a number.\n");
        continue;
    }
    int iContain = IsContainNum(iArray, iAlen, iX);
    if (iContain < 0)
        printf("not found: -1\n");
    else
        printf("found at index %d\n", iContain);
}
```

`-1` as the sentinel means the array cannot contain it as a value to search for; that is acceptable for this exercise, where the array holds positive numbers. A search that must accept every `int` should quit on end of input only. The linear search visits every element in the worst case; on an unsorted array there is no faster general method, and on the sorted array from exercise 1 a binary search would need `log2(10)`, about four comparisons. The linear search is the right exercise for a first search function.

The worksheet has two copies of `IsContainNum`, one in exercise 13 and one in exercise 15, with the same body. A program that contains both copies would fail to link with a duplicate symbol; each exercise is meant as a separate program. Exercise 15 also computes `sizeof(iArray) / sizeof(iArray[0])` inside the loop on every iteration. The value is constant; compute it once before the loop.

### Inserting into a sorted array

Exercise 14 declares `int iArrayNums[6] = {10, 20, 30, 40, 50};` and inserts one integer so that all six remain in ascending order. The algorithm is correct: find the first element larger than the new value, shift everything from the end down to that position one place to the right, and write the new value. Three details are worth checking:

- **The array has six elements, five initialised.** The sixth is zero, which is harmless because it is overwritten by the first shift, but the declaration states the intent better as `int iArrayNums[6] = {10, 20, 30, 40, 50};` with the trailing zero understood, or by counting five values and leaving the last for the insertion.
- **The insertion index defaults to 5.** When the new value is larger than every element, no element is greater, `iChangeIndex` stays `5`, the shift loop `for (int i = 4; i >= 5; i--)` does not run, and the value is written at index 5. Correct.
- **The new value equal to an existing one.** The condition is `iArrayNums[i] > iInsertNum`, strict, so the new value is placed after any equal elements. Inserting `30` gives `10 20 30 30 40 50`. That is a valid ascending order and keeps the insertion stable.

The shift loop reads `iArrayNums[i]` and writes `iArrayNums[i + 1]` for `i` from 4 down to `iChangeIndex`. Going downward is essential: an upward loop would overwrite the element before it is copied. The same pattern is `memmove(&a[k + 1], &a[k], (5 - k) * sizeof a[0])`, which the compiler may turn into a single block move. The explicit loop is easier to check by eye.

The function should refuse to insert when the array is full, or the sixth element is lost. The worksheet hard-codes the size 6 and the count 5; a general version takes both.

## Two-dimensional array exercises

### Printing a matrix as a table

Exercise 16 reads a 3-by-4 matrix and prints it with `%3d` per element and a newline after each row. The program is correct. The width `3` fits values up to 999; negative numbers use one of the three columns for the minus sign, so `-12` fills the width exactly. For wider values use `%5d` or compute the width from the data. The print loop is two nested loops with the newline in the outer one, after the inner loop ends; a newline inside the inner loop would print one element per line.

### Transposing a matrix

Exercise 17 reads a 2-by-3 matrix `a`, writes its transpose into a 3-by-2 matrix `b` with `b[i][j] = a[j][i]`, and prints `b`. The code is correct. The transpose is a new array, not an in-place swap: `a` has a different shape, so the destination cannot be the same object. For a square matrix the swap `a[i][j] <-> a[j][i]` for `i < j` works in place; for a rectangular one it does not, which is why the exercise uses two arrays. With `1 2 3 / 4 5 6` the output is `1 4 / 2 5 / 3 6`.

### Maximum and minimum, with position

Exercise 18 finds the maximum of a fixed 3-by-5 matrix with the value `90`. The code is correct: it starts with `iMax = iTwoArray[0][0]` and visits every element, including the first one again, which changes nothing.

Exercise 21 finds the minimum and its row and column. The code is correct for this matrix, which has a unique minimum of `2` at row 0, column 1, printed as row 1, column 2 because the program adds 1 to both indices. There is a latent bug: `iRowIndex` and `iColIndex` are not initialised. If the minimum is at `[0][0]`, the comparison `iTwoArray2[i][j] < iMin` is never true, the indices keep whatever the stack held, and the program prints a garbage position. Initialise both to `0` at the declaration:

```c
int iMin = iTwoArray2[0][0];
int iRowIndex = 0;
int iColIndex = 0;
```

The comparison is strict, so for a repeated minimum the position reported is the first one in row-major order. The printed row and column are one-based; the array indices are zero-based. State which convention the output uses, because a reader comparing the output with the array literal will otherwise be off by one.

### Minimum of each column

Exercise 22 computes the minimum of each column. The outer loop is over columns, `i` from 0 to 4, and the inner loop over rows. The variable naming is inverted, `i` for the column and `j` for the row, which makes the code hard to read but not wrong. The code is correct. Its output for the matrix is `2, 4, 3, 20, 10`.

### The main diagonal

Exercise 23 sums the main diagonal of a 3-by-3 matrix. The code tests `i == j` inside a full double loop and is correct: `10 + 5 + 80 = 95`. A single loop is shorter:

```c
int iSum = 0;
for (int i = 0; i < 3; i++)
    iSum += iTwoArray4[i][i];
```

The single loop relies on the matrix being square. For a rectangular matrix the diagonal has `min(rows, cols)` elements; for the 3-by-5 matrices above it has three, at `[0][0]`, `[1][1]` and `[2][2]`.

### Five students, three scores

Exercise 20 stores five students' scores in a 5-by-3 matrix and prints each student's average with `iSum / 3.0f`. The division is floating point because of the `3.0f`, so the code is correct: the averages are `83.000000`, `86.000000`, `66.666664`, `90.000000` and `95.666664` with `%f` on `float`. The repeating decimals show the binary approximation of `1/3`. For two decimal places use `%.2f` and print a `double`, and accumulate in `double` to avoid the rounding at `float` precision: `266 / 3.0` is `88.666666...`, which `float` prints as `88.666664`. The `%f` default of six digits is more precision than the scores justify.

## What the exercises have in common

- **Loop bounds are off by one in three places.** The reverse print stops at index 1, the top-three pass starts from the end, and the sentinel search never ends. Check the bound on a small array by hand: for `n` elements, the last valid index is `n - 1`, and a backward loop that includes index 0 tests `i >= 0`.
- **Integer division is used for averages.** `iSum / length` is an integer whenever both operands are integers. Cast one operand to `double`, or divide by `3.0` as exercise 20 does.
- **Special cases are patched instead of fixing the rule.** Printing `1` as prime is the clearest example. A function like `IsPrime` with one clear rule replaces the special case.
- **Input is not checked.** Every `scanf` should be tested for its return value, and the search loops need an exit condition that does not depend on the user closing the window.
- **Output variables are left uninitialised.** `iRowIndex` and `iColIndex` in exercise 21 work only because the minimum is not at `[0][0]`. Initialise every accumulator and every index variable that is reported.
