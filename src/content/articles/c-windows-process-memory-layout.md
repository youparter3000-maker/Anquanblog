---
title: "Windows Process Memory Layout: Segments, Data Sections, and Base Addresses"
description: "Windows 32-bit process layout: code, data, heap, stack, why initialized globals enlarge the exe, and how ImageBase and ASLR affect addresses."
slug: c-windows-process-memory-layout
category: c-basics
authorId: owner
status: published
review: approved
editorialVersion: 1
publishedAt: "2026-12-26T03:35:12.000Z"
updatedAt: "2026-12-26T03:35:12.000Z"
sources:
  - title: "Program Memory Layout, Scope, and Lifetime"
    url: "https://zcnwvv3680b2.feishu.cn/wiki/MvR2wn3YQicht6k5od5cvuTYnHe"
    accessed: "2026-12-26"
corrections: []
---

## The 4 GiB address space a 32-bit Windows process sees

On 32-bit x86 Windows, a process addresses `0x00000000` through `0xFFFFFFFF` — 4 GiB of **virtual** address space, not physical RAM. By default the upper half, starting at `0x80000000`, belongs to the kernel; the lower half belongs to the process. The kernel half is shared across all processes, which is why kernel data and drivers live at the same addresses everywhere. Each process gets its own user-space mapping.

The lowest 64 KiB (`0x00000000`..`0x0000FFFF`) is kept unallocated as a guard region. Dereferencing a null pointer or a small handle-sized integer lands there and faults immediately instead of touching real data. Calling it the "high 64 KiB" is a slip: it is the *low* end of the address space, even though a diagram drawn with low addresses at the top puts it at the top of the page.

![32-bit x86 Windows address space and a module's segments](/figures/windows-process-memory-layout.svg)

Three details the note compresses too far:

- **Kernel space is not synonymous with Ring 0.** x86 defines four privilege levels (Ring 0..3); Windows runs kernel code at Ring 0 and user code at Ring 3. Privilege level and address range are related but distinct concepts.
- **`/3GB` is not free memory.** Booting with `/3GB` (`increaseuserva=3072`) moves the user/kernel boundary to `0xC0000000`, giving a large-address-aware process 3 GiB of user space and shrinking the kernel to 1 GiB. The executable must carry `IMAGE_FILE_LARGE_ADDRESS_AWARE`, and the smaller kernel pool has consequences of its own.
- **This is the 32-bit layout only.** 64-bit Windows does not split a 4 GiB space in half; user-space addresses are far larger, and the `0x80000000` boundary does not apply.

A running process is its main executable plus auxiliary modules (DLLs such as `kernel32.dll`) plus the mapped kernel area. The note's whiteboard draws this as a tall address bar with one module enlarged beside it; the figure above restores that layout with the annotations in English.

## Code, data, heap, stack — and what `wres` actually means

Every platform shares four broad regions, whatever the compiler calls them:

| Region | Contents | Typical protection |
| --- | --- | --- |
| code (`.text`) | machine instructions | read + execute, not writable |
| data (`.data`, `.rdata`, `.bss`) | globals, static variables, string literals | read-only for constants, read/write for variables |
| heap | `malloc` / `new` allocations | read/write, grows toward higher addresses |
| stack | arguments, return address, caller's frame pointer, local variables, saved registers | read/write, grows toward lower addresses |

The WinHex view shows protection flags as `wres`: `w` writable, `r` readable, `e` executable, `s` shared. **These are memory protection flags, not names that different vendors give to a "read-only section".** PE files organize content into named sections (`.text`, `.rdata`, `.data`, `.bss` by convention), and the section header's characteristics flags decide how the loader maps each page. Two sections with identical attributes may be merged by the linker, so "physically merged, logically separate" is a reasonable intuition only if you mean *sections*, not C-level categories. Do not read `r` alone as "this is a constant region": `.text` is also readable, and read-only data is not necessarily in a section named `.rdata`.

## Why initialized data is kept separate from zero-initialized data

Global and static variables have static storage duration: their storage exists from module load, before `main` runs. C requires zero-initialization for objects without an explicit initializer, and requires explicit initial values to be present when execution begins. The linker exploits the difference:

- **Non-zero initial values must be stored in the exe file.** Every byte of the initializer has to be read from disk and copied into memory at load time.
- **Uninitialized and all-zero static objects need only their size recorded.** The loader allocates the pages and zero-fills them; no per-element bytes are stored in the file. This region is traditionally called `.bss` ("Better Save Space"). In PE files it is often represented as the uninitialized portion of a section whose `VirtualSize` exceeds `SizeOfRawData`, rather than as a standalone section named `.bss`.

![Static data classification and measured exe sizes](/figures/data-section-and-exe-size.svg)

The note demonstrates this with VC6.0 building `proTest.exe` (Win32 Debug) from one program with a large global `int` array, changing only its initializer:

| Global array declaration | `proTest.exe` size |
| --- | --- |
| no initializer | 169 KB |
| `= {0}` | 173 KB |
| `= {1}` | 1,113 KB |

The jump from ~170 KB to 1,113 KB is the array's non-zero bytes now living inside the exe. The 4 KB difference between 169 KB and 173 KB is routine build-to-build variation, not evidence that `= {0}` changes the file size in a meaningful way. MSVC treats an all-zero initializer like zero-initialized data, but **that is a linker optimization, not a requirement of the C standard**: C only guarantees the initial value, not how it is encoded on disk.

Two corrections to the note's data-section description:

- It repeats "the uninitialized region saves exe file size" three times and never says *how*, then later adds the real reason ("initialized data records its initial value; uninitialized only records its size"). The mechanism above is that reason.
- It lists "global variables, static variables, **and string literals**" under the uninitialized region. String literals are initialized, read-only data — they can never be in `.bss`. Related distinction: `char g_szBuf1[] = "Hello";` declares a **writable, initialized array** whose bytes are copied from the literal at load time, while `const char g_szBuf2[] = "Myname";` is a const object. The literal `"Hello"` itself is read-only; the array `g_szBuf1` is not.

## Same-type objects cluster — but do not rely on the order

The note's rule of thumb is "first distinguish initialized from uninitialized, then constant from variable; put objects of the same type together." The VC6.0 Watch window shows roughly that layout:

| Declaration | Watch address / value |
| --- | --- |
| `char g_szBuf1[] = "Hello";` | `0x00426bd4  "Hello"` |
| `const char g_szBuf2[] = "Myname";` | `0x00426bdc  "Myname"` |
| `const int g_nTest1 = 0x54624;` | `0x54624` (345,636) |
| `int g_nTest2 = 0x45678;` | `0x45678` (284,280) |
| `int g_arry[20];` | `0x00429e60` |
| `int g_nTest3;` | `0x00429e50` |

A second screenshot places four `const` objects in declaration order with alignment padding between them:

| Declaration | Address | Size / step |
| --- | --- | --- |
| `const int g_nTest3 = 100;` | `0x00422B24` (`64 00 00 00`) | 4 bytes |
| `const int g_nTest4 = 200;` | `0x00422B28` (`C8 00 00 00`) | 4 bytes |
| `const char g_szBuf3[50] = {'a'};` | `0x00422B2C` (`61 00 ...`) | 50 bytes |
| `const char g_szBuf4[50] = {'b'};` | `0x00422B60` (`62 00 ...`) | +`0x34` (52 bytes: 50 + 2 padding) |

`g_szBuf1` and `g_szBuf2` are 8 bytes apart (`0x00426bdc - 0x00426bd4`), which fits `"Hello\0"` rounded up to 4-byte alignment. The four `const` objects advance by 4, 4, and 52 bytes — the last step includes alignment padding to a 4-byte boundary.

The useful correction is about authority. **The OS does not allocate by business logic, and C does not guarantee this ordering.** It is the compiler and linker that group objects by section attributes and initialization state, then lay them out with alignment rules. Within one VC6.0 build, same-category objects often land near each other in declaration order; change the compiler, optimization level, or linker and that adjacency can disappear. Notice also that `g_szBuf1` (writable) and `g_szBuf2` (`const`) sit only 8 bytes apart in the same `0x00426bxx` neighborhood — do not assume every `const` object is guaranteed its own read-only section. Never write code that depends on the relative address of two separate objects.

## Base address `0x00400000`, PE headers, and ASLR

Open the process at `0x00400000` in WinHex and the first two bytes are `4D 5A` — `"MZ"`, the DOS/PE signature — with `"Hello"` and `"www.sloveo.com"` from the program's initialized data visible nearby. `0x00400000` (4,194,304, 4 MiB) is the **typical default `ImageBase`** for a 32-bit PE executable, not a universal constant. VC6.0 lets you change it in *Project Settings → Link → Category: Output → Base address*, and modern toolchains use the `/BASE` linker option.

The relationship is:

```text
VA  = ImageBase + RVA
RVA = VA - ImageBase
```

For `g_szBuf1` observed at `0x00424A30` with `ImageBase = 0x00400000`:

```text
RVA = 0x00424A30 - 0x00400000 = 0x24A30  (150,064)
```

**An RVA is not a raw byte offset in the exe file.** Converting an RVA to a file offset requires reading the PE section table, because each section has its own `VirtualAddress` and `PointerToRawData`. The note's phrase "current address - 0x00400000" computes the RVA, valid only when the module actually loaded at that base.

![PE base address, RVA, and initialized data in file versus memory](/figures/pe-base-address-and-data.svg)

Address randomization breaks the fixed-base calculation entirely:

- With `/DYNAMICBASE` (ASLR), Windows may load the module at a different base address when the preferred one is unavailable or when randomization applies, then fix up absolute references using the PE relocation table (`.reloc`).
- With a randomized base, `0x00424A30` is meaningless as a runtime address. Get the real base at runtime with `GetModuleHandle(NULL)` and add the RVA.
- On modern systems, 32-bit executables also need `IMAGE_FILE_LARGE_ADDRESS_AWARE` to use address space above 2 GiB, and stack/module addresses are no longer reproducible across runs the way they were in VC6.0.

Two short remarks from the note need unpacking. "Do not edit the exe header directly" holds in practice because `ImageBase`, the section table, and relocation entries are interdependent; a hand-edited header that is internally inconsistent will fail to load. And "public read, private write" describes **copy-on-write** for shared pages: mapped read-only pages (such as DLL code) are shared across processes, and a process that writes to such a page receives its own private copy. It is a property of shared mapped pages, not a blanket description of the data section.

## Two notes carried over from the source screenshots

The figures in this article are clean redraws of the author's VC6.0 + WinHex screenshots; every address, byte, and file size quoted above is taken verbatim from them. The whiteboard's handwritten `0`, `64K`, `80000000`, and `FFFFFFFF` markers correspond to the low 64 KiB guard region, the `0x80000000` kernel boundary, and the top of the 32-bit address space. Its "kernel.dll" label refers to `kernel32.dll`.

The source note also mentions the program quality order — reliability, stability, disk space, efficiency — and the fact that objects with static storage duration are initialized before `main`. Both matter here: keeping uninitialized data out of the file saves disk space without sacrificing reliability, because the loader zero-fills it before any code runs.
