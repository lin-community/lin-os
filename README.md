# lin-os

English | [简体中文](README.zh-CN.md)

Pure-Lin zero-GC microkernel OS and unikernel skeleton built with a strictly acyclic layered DAG architecture (`0` import cycles). Composes `fs-bare` (COW block filesystem), `net-bare` (bare-metal TCP/IP stack), and `rtos` (deterministic O(1) priority scheduler) with zero duplicated FS, networking, or scheduling logic. Requires Lin `>=0.22.0`.

> **Verification Scope Note**: All kernel subsystems—boot descriptors, 4-level/Sv39 MMU page tables, slab/bump/frame allocators, VirtIO/RAM/Loopback drivers, VFS mounting `fs-bare`, `net-bare` loopback networking, `rtos` scheduling, syscalls, and interactive shell—are verified end-to-end offline on host/native and compile cleanly (`0` warnings) across `--bare`, `aarch64-none --bare`, `riscv64-none --bare`, `wasm32-wasi`, `x86_64-linux`, and `aarch64-linux`. Real QEMU firmware/hardware boot image verification is scheduled for Phase B Gate 7.

## Layered Acyclic DAG Architecture (`0` Import Cycles)

```text
Layer 5 (facade):   lin_os           (src/lin_os.lin)
                      │
Layer 4 (kernel):   lin_os.kernel    (src/kernel/{syscall,shell,kernel}.lin)
                      │               └─ reuses rtos.Kernel, net_bare.NetStack
Layer 3 (vfs):      lin_os.vfs       (src/vfs/{path,fd,vfs}.lin)
                      │               └─ mounts fs_bare.FsBare at /
Layer 2 (drivers):  lin_os.drivers   (src/drivers/{uart,blk,nic}.lin)
                      │               └─ implements fs_bare.BlockDevice, net_bare.NetDevice
Layer 1 (mm):       lin_os.mm        (src/mm/{frame,pagetable,slab}.lin)
                      │
Layer 0 (leaf):     lin_os.arch      (src/arch/{error,boot,trap}.lin)
```

- **100% `@file:NoGC` Kernel Core**: Every non-test module across all 6 layers is annotated `@file:NoGC` with zero heap allocations and zero external FFI or native library dependencies.
- **Strict Reuse (Zero Duplication)**:
  - Storage: mounts `lin-community/fs-bare` (`FsBare`) over `RamBlockDevice` / `VirtioBlkDriver` / `KernelBlockDevice` implementing `fs_bare.BlockDevice`.
  - Networking: attaches `lin-community/net-bare` (`NetStack`) over `LoopbackNicDriver` / `VirtioNetDriver` / `KernelNetDevice` implementing `net_bare.NetDevice`.
  - Scheduling: runs `lin-community/rtos` (`rtos.Kernel`) via `KernelIrqController` (`rtos.IrqController`), `KernelSystemClock` (`rtos.SystemClock`), and `KernelContextHook` (`rtos.ContextHook`).

## Subsystems

- **`lin_os.arch`**: UEFI / Multiboot2 / DeviceTree `BootInfo` validator (non-overlapping memory map, framebuffer, UART serial descriptor) and 64-vector `TrapTable` abstracting x86_64 IDT, AArch64 `VBAR_EL1`, and RISC-V `stvec`.
- **`lin_os.mm`**:
  - `FrameAllocator`: 4 KiB physical frame bitmap allocator (`FromBootInfo`, contiguous allocation, double-free & alignment checks).
  - `PageTable`: Hardware-accurate 9-bit VPN radix walker supporting both **4-level 48-bit** (x86_64/AArch64) and **Sv39 39-bit** (RISC-V) paging with R/W/X/U permissions, default W^X enforcement, non-present guard pages (`GuardPageFault`), `ProtectPage`, `UnmapPage`, and TLB flush tracking.
  - `BumpAllocator` & `KernelSlab`: Bounded early-boot bump arena (4 KiB) and 2-class slab allocator (64 B + 256 B) with zero-on-free and double-free detection.
- **`lin_os.drivers`**: `UartConsole` TX/RX ring buffer, `RamBlockDevice` & `VirtioBlkDriver` (`fs_bare.BlockDevice`), and `LoopbackNicDriver` & `VirtioNetDriver` (`net_bare.NetDevice`, 12-byte `virtio_net_hdr_v1` framing).
- **`lin_os.vfs`**: Strict path normalization (`NormalizePath` rejecting relative paths, `..` traversal, backslashes, and control bytes), capability-checked `FdTable` (pre-opened FDs `0`/`1`/`2` on `/dev/console`), and `VfsRouter` uniting `fs-bare` rootfs (`/`) with `/dev/console`, `/dev/null`, `/proc/uptime`, and `/proc/meminfo`.
- **`lin_os.kernel`**: 6-stage deterministic `LinKernel.Boot`, unified syscall dispatcher (`SysRead`, `SysWrite`, `SysOpen`, `SysClose`, `SysYield`, `SysNetSend`, `SysNetRecv`, `SysGetPid`, `SysUptime`, `SysMkdir`, `SysUnlink`), and zero-GC interactive shell (`uname`, `mem`, `ls`, `cat`, `write`, `netstat`, `ps`, `halt`, `help`).

## Usage

```toml
[dependencies]
lin_os = { pkg = "lin-community/lin-os", version = "^0.1.0" }
fs_bare = { pkg = "lin-community/fs-bare", version = "^0.1.0" }
net_bare = { pkg = "lin-community/net-bare", version = "^0.1.0" }
rtos = { pkg = "lin-community/rtos", version = "^0.1.0" }
```

```lin
import lin_os
import net_bare

fun RunMicrokernel() -> Unit ! lin_os.OsError {
	var blk = lin_os.KernelBlockDevice.NewRam()
	let cfg = lin_os.KernelConfig.Default(.Aarch64, 0x4000_0000u64, 512u64 * 1024u64)
	let nic = lin_os.KernelNetDevice.NewLoopback(cfg.netConfig.mac, net_bare.DEFAULT_MTU, true)
	var k = try lin_os.LinKernel.Boot(cfg, var blk, nic)
	let out: Array[U8, 256] = Array.Zero()
	_ = try k.ExecShell(b"uname", out.AsSlice())
	_ = try k.ExecShell(b"write /hello.txt hello lin-os", out.AsSlice())
	_ = try k.ExecShell(b"cat /hello.txt", out.AsSlice())
	try k.Halt()
	.Ok(.())
}
```

## Benchmarks

Measured with `lin bench --samples 3 --time 150ms .` on `aarch64-macos` (`lin 0.22.0-dev`):

| Benchmark | Median | Mean | B/op | allocs/op |
| :--- | ---: | ---: | ---: | ---: |
| `BenchOsPageTableMapTranslateUnmap` | `12.0 us` | `12.1 us` | `0 B` | `0` |
| `BenchOsSyscallDispatch` | `22.5 us` | `29.5 us` | `0 B` | `0` |
| `BenchOsVfsReadWrite` | `337.1 us` | `345.4 us` | `0 B` | `0` |

## Cross-Target Verification

Passes `lin check --deny-warnings` (`0` warnings) across all 7 targets:
- `--bare`
- `--bare --target aarch64-none`
- `--bare --target riscv64-none`
- `--target wasm32-wasi`
- `native --include-tests`
- `--target x86_64-linux`
- `--target aarch64-linux`

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
