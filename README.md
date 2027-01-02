# lin-os

English | [简体中文](README.zh-CN.md)

Pure-Lin zero-GC microkernel OS and unikernel skeleton built with a strictly acyclic 6-layer DAG architecture (`0` import cycles, `0` `unsafe`). Composes `fs-bare@^0.2.0` (locked `0.2.1`, COW block filesystem), `net-bare@^0.2.0` (locked `0.2.1`, bare-metal TCP/IP stack), and `rtos@^0.2.0` (locked `0.2.1`, deterministic O(1) priority scheduler) with zero duplicated FS, networking, or scheduling logic. Current release: **`0.2.1`** (requires Lin `>=0.22.0`).

> **Verification Scope & Honest Hardware Gap Note (Software-State `S-ready`)**:
> - **Verified (Software-State)**: All 6 kernel layers—4-arch boot/trap/MMU/SMP descriptors, dynamic frame/page-table/slab/uaccess memory management, capability handles, HAL traits & `ShmRing`, VFS mounting `fs-bare@0.2.1` + long-path `TmpFs`, `net-bare@0.2.1` networking, `rtos@0.2.1` scheduling (including priority inheritance & time-slice preemption), domain-grouped syscalls (`0x00xx..0x60xx`), PAL-47 contract shell, L0 rescue shell, and fault-isolation suites—pass end-to-end offline on native (`default`, `--opt speed`, `--race`), pass a `>= 60 s` 8-worker concurrent simulation & fault-injection stress harness (`0` unexpected errors, `0` leaks), and compile cleanly (`0` warnings) across all 4 bare-metal targets (`x86_64-none`, `aarch64-none`, `riscv64-none`, `loongarch64-none`).
> - **Explicit Unverified Hardware & Soak Gaps**: Real bare-metal / UEFI / QEMU boot, hardware interrupt controller delivery (APIC/GIC/PLIC/EXTIOI), and hardware MMU page-table walk execution across the 4+1 targets have **not** been executed on physical hardware or QEMU in `0.2.1`, and a 24-hour `x86_64-linux` soak test has **not** been run. This release is verified to **software-state `S-ready`** only.

## Layered Acyclic 6-Layer DAG Architecture (`0` Import Cycles, `0` `unsafe`)

```text
Facade:             lin_os           (src/lin_os.lin)
                      │
Layer 5 (kernel):   lin_os.kernel    (src/kernel/{syscall,pal,shell,kernel_shell,kernel_sys,kernel}.lin)
                      │               └─ domain syscalls 0x00xx..0x60xx, PAL-47, L0 shell, rtos + net_bare
Layer 4 (vfs):      lin_os.vfs       (src/vfs/{path,fd,tmpfs,vfs}.lin)
                      │               └─ mounts fs_bare@0.2.0 at / + long-path TmpFs
Layer 3 (drivers):  lin_os.drivers   (src/drivers/{uart,blk,nic}.lin)
                      │               └─ implements fs_bare.BlockDevice, net_bare.NetDevice
Layer 2 (cap/hal):  lin_os.cap       (src/cap/handle.lin)
                    lin_os.hal       (src/hal/{traits,shm_ring}.lin)
                      │
Layer 1 (mm):       lin_os.mm        (src/mm/{frame,pagetable,slab,uaccess}.lin)
                      │
Layer 0 (arch):     lin_os.arch      (src/arch/{error,boot,trap,mmu,smp}.lin)
```

- **100% `@file:NoGC`, `0` `unsafe` Kernel Core**: Every non-test module across all 6 layers is annotated `@file:NoGC` with zero heap allocations, zero `unsafe`, and zero external FFI dependencies.
- **Strict Reuse (Zero Duplication)**:
  - Storage: mounts `lin-community/fs-bare@^0.2.0` (`Rename`, `Sync`, `MkdirAll`, `ReadDirPacked`, `ProbeDir`) over `KernelBlockDevice`.
  - Networking: attaches `lin-community/net-bare@^0.2.0` (`NetStack`) over `KernelNetDevice`.
  - Scheduling: runs `lin-community/rtos@^0.2.0` (`rtos.Kernel`) via `KernelIrqController`, `KernelSystemClock`, and `KernelContextHook`.

## Subsystems

- **`lin_os.arch`**: 4-arch (`X86_64`, `Aarch64`, `Riscv64`, `LoongArch64`) `BootInfo` (up to 64 mmap regions, 512 B cmdline, ACPI/FDT/GOP, OTA A/B rollback slots), hardware-neutral `MmuFlags` + `IommuDomain`, SMP `CpuLocal`/`IrqSpinLock`/`SmpTopology`, and 64-vector `TrapTable`.
- **`lin_os.mm`**:
  - `FrameAllocator`: dynamic coalescing extent allocator (no 16 MiB cap, runtime `AddManagedRegion`, fail-closed OOM).
  - `PageTable` & `PtNodePool`: compact 4-level / Sv39 radix mapper (64 inline nodes + 256 external pool nodes), default W^X enforcement, guard pages, `MapPageMmu`, `ProtectPage`, `UnmapPage`, and TLB flush tracking.
  - `BumpAllocator`, `KernelSlab`, & `DynamicSlab`: dynamic frame-backed 4-class slab (`64 B` / `256 B` / `1024 B` / `4096 B`) with `ReclaimEmptyPages` and fail-closed OOM.
  - `ValidateUserRange`, `CopyFromUser`, `CopyToUser`: atomic fail-closed user/kernel copy guards rejecting null, kernel-half, wraparound, unmapped, guard, and RO-write faults.
- **`lin_os.cap` & `lin_os.hal`**: per-process `HandleTable` (`R|W|X|GRANT|REVOKE`, monotonic grant attenuation, cascading revocation, exit `CloseAllForOwner`), HAL traits (`BlockDevice`, `NetDevice`, `VfsOps`, `DisplaySurface`, `MemoryDisplaySurface`), and framed SPSC `ShmRing`.
- **`lin_os.drivers` & `lin_os.vfs`**: `UartConsole`, RAM/VirtIO block & NIC drivers, capability-checked `FdTable`, `VfsRouter` wired to `fs-bare@0.2.0`, and long-path (`512 B`) quota-enforced `TmpFs`.
- **`lin_os.kernel`**: 6-stage `LinKernel.Boot`, domain-grouped v2.0 syscalls (`0x00xx` Mem, `0x10xx` VFS, `0x20xx` Proc/Thread, `0x30xx` Net, `0x40xx` IPC/Cap, `0x50xx` Dev/IRQ/DMA, `0x60xx` Gfx, `SYSCALL_ABI_VERSION`), 47-symbol `PAL-47` contract shell (`Tier 0: 10 + FS: 11 + Proc: 9 + Threads: 7 + Net: 10`), and L0 rescue shell (`uname`, `mem`, `mm`, `ls`, `cat`, `write`, `netstat`, `ps`, `irq`, `bus`, `dmesg`, `halt`, `help`).

## Usage

```toml
[dependencies]
lin_os = { pkg = "lin-community/lin-os", version = "^0.2.1" }
fs_bare = { pkg = "lin-community/fs-bare", version = "^0.2.1" }
net_bare = { pkg = "lin-community/net-bare", version = "^0.2.1" }
rtos = { pkg = "lin-community/rtos", version = "^0.2.1" }
```

## Benchmarks (`Lin 0.22.0`, `aarch64-macos`, `--opt speed`)

Measured with `lin bench --opt speed --time 100ms --samples 3 .`:

| Benchmark | Median | Mean | B/op | allocs/op |
|---|---:|---:|---:|---:|
| `BenchOsPageTableMapTranslateUnmap` | `2.4 us` | `2.3 us` | `0 B` | `0` |
| `BenchOsSyscallDispatch` | `23.1 us` | `23.3 us` | `0 B` | `0` |
| `BenchOsVfsReadWrite` | `192.1 us` | `191.8 us` | `0 B` | `0` |

## Cross-Target Verification

Passes `lin check --deny-warnings` (`0` warnings) across all 4 bare-metal architectures plus host tests (`--opt speed` and `--race`):
- `--bare --target x86_64-none`
- `--bare --target aarch64-none`
- `--bare --target riscv64-none`
- `--bare --target loongarch64-none`
- `native --include-tests`

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
