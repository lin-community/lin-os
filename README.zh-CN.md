# lin-os

[English](README.md) | 简体中文

采用严格无环 6 层 DAG 架构（零循环导入、零 `unsafe`）的纯 Lin 零 GC 微内核操作系统与 Unikernel 骨架。直接复用 `fs-bare@^0.2.0`（锁定 `0.2.1`，COW 块文件系统）、`net-bare@^0.2.0`（锁定 `0.2.1`，裸机 TCP/IP 协议栈）与 `rtos@^0.2.0`（锁定 `0.2.1`，确定性 O(1) 优先级调度器），零重复实现文件系统、网络协议栈或任务调度器。当前版本：**`0.2.1`**（要求 Lin `>=0.22.0`）。

> **验证范围与诚实硬件边界声明（软件态 `S-ready`）**：
> - **已验证（软件态）**：全部 6 层内核子系统——4 架构引导/陷阱/MMU/SMP 抽象、动态物理帧/可扩展页表/动态 Slab/用户态安全拷贝、能力句柄表、HAL 与 `ShmRing`、挂载 `fs-bare@0.2.1` 与长路径 `TmpFs` 的 VFS、`net-bare@0.2.1` 协议栈、`rtos@0.2.1` 调度器（含优先级继承与时间片抢占）、分域系统调用（`0x00xx..0x60xx`）、PAL-47 契约外壳、L0 急救 Shell 与故障隔离测试——均已通过本地端到端与故障注入测试（默认、`--opt speed`、`--race`）、8 并发工作协程 `>= 60 s` 仿真压测与故障注入（`0` 异常错误、`0` 泄漏），并以 `0` 警告通过全部 4 架构裸机检查（`x86_64-none`、`aarch64-none`、`riscv64-none`、`loongarch64-none`）。
> - **尚未覆盖的真实硬件与长稳边界**：`0.2.1` **尚未**在真实裸机、UEFI 固件或 QEMU 4+1 平台上执行真机引导、硬件中断控制器（APIC/GIC/PLIC/EXTIOI）与硬件 MMU 页表遍历实测，也**尚未**运行 24 小时 `x86_64-linux` 长稳浸泡测试；当前版本诚实定位为**软件态 `S-ready`**。

## 严格分层无环 6 层 DAG 架构（零循环导入、零 `unsafe`）

```text
门面层:             lin_os           (src/lin_os.lin)
                      │
Layer 5 (内核层):   lin_os.kernel    (src/kernel/{syscall,pal,shell,kernel_shell,kernel_sys,kernel}.lin)
                      │               └─ 分域系统调用 0x00xx..0x60xx、PAL-47、L0 Shell、rtos 与 net_bare
Layer 4 (VFS 层):   lin_os.vfs       (src/vfs/{path,fd,tmpfs,vfs}.lin)
                      │               └─ 在 / 挂载 fs_bare@0.2.0 + 长路径 TmpFs
Layer 3 (驱动层):   lin_os.drivers   (src/drivers/{uart,blk,nic}.lin)
                      │               └─ 直接实现 fs_bare.BlockDevice 与 net_bare.NetDevice
Layer 2 (能力/HAL): lin_os.cap       (src/cap/handle.lin)
                    lin_os.hal       (src/hal/{traits,shm_ring}.lin)
                      │
Layer 1 (内存层):   lin_os.mm        (src/mm/{frame,pagetable,slab,uaccess}.lin)
                      │
Layer 0 (架构层):   lin_os.arch      (src/arch/{error,boot,trap,mmu,smp}.lin)
```

- **100% `@file:NoGC`、零 `unsafe` 内核核心**：全部 6 层非测试源码均启用 `@file:NoGC`，零堆分配、零 `unsafe`、零外部 FFI 依赖。
- **严格复用（零重复造轮子）**：
  - 存储：在根路径 `/` 挂载 `lin-community/fs-bare@^0.2.0`（支持 `Rename`、`Sync`、`MkdirAll`、`ReadDirPacked`、`ProbeDir`）。
  - 网络：直接驱动 `lin-community/net-bare@^0.2.0`（`NetStack`）。
  - 调度：通过 `KernelIrqController`、`KernelSystemClock` 与 `KernelContextHook` 直接运行 `lin-community/rtos@^0.2.0`。

## 核心子系统

- **`lin_os.arch`**：支持 4 架构（`X86_64`、`Aarch64`、`Riscv64`、`LoongArch64`）的 `BootInfo`（64 条内存映射、512 B 命令行、ACPI/FDT/GOP、OTA A/B 回滚槽）、硬件无关 `MmuFlags` 与 `IommuDomain`、SMP `CpuLocal`/`IrqSpinLock`/`SmpTopology`，以及 64 向量 `TrapTable`。
- **`lin_os.mm`**：
  - `FrameAllocator`：动态合并物理区间页帧分配器（突破 16 MiB 上限，支持 `AddManagedRegion` 运行时扩容与 fail-closed OOM）。
  - `PageTable` 与 `PtNodePool`：紧凑 4 级 / Sv39 页表映射器（64 内联节点 + 256 外部扩展节点池）、默认 W^X 强制、守卫页、`MapPageMmu`、`ProtectPage`、`UnmapPage` 与 TLB 刷新计数。
  - `BumpAllocator`、`KernelSlab` 与 `DynamicSlab`：基于物理帧动态扩容的 4 级 Slab（`64 B`/`256 B`/`1024 B`/`4096 B`），支持空页回收与 fail-closed OOM。
  - `ValidateUserRange`、`CopyFromUser`、`CopyToUser`：原子 fail-closed 用户态访存边界保护，拦截空指针、内核态地址、回绕溢出、未映射/守卫页与只读写入。
- **`lin_os.cap` 与 `lin_os.hal`**：进程级能力句柄表 `HandleTable`（`R|W|X|GRANT|REVOKE`、权限单调衰减授予、级联撤销与退出自动清理 `CloseAllForOwner`）、HAL 契约（`BlockDevice`、`NetDevice`、`VfsOps`、`DisplaySurface`、`MemoryDisplaySurface`）与定帧 SPSC 共享环 `ShmRing`。
- **`lin_os.drivers` 与 `lin_os.vfs`**：`UartConsole`、RAM/VirtIO 块与网卡驱动、能力检查 `FdTable`、对接 `fs-bare@0.2.0` 的 `VfsRouter` 与支持 `512 B` 长路径与字节配额的 `TmpFs`。
- **`lin_os.kernel`**：6 阶段 `LinKernel.Boot`、分域 v2.0 系统调用（`0x00xx` 内存、`0x10xx` VFS、`0x20xx` 进程/线程、`0x30xx` 网络、`0x40xx` IPC/能力、`0x50xx` 设备/IRQ/DMA、`0x60xx` 图形，`SYSCALL_ABI_VERSION`）、47 符号 `PAL-47` 契约外壳（`Tier 0: 10 + FS: 11 + Proc: 9 + Threads: 7 + Net: 10`）与 L0 急救 Shell（`uname`、`mem`、`mm`、`ls`、`cat`、`write`、`netstat`、`ps`、`irq`、`bus`、`dmesg`、`halt`、`help`）。

## 使用示例

```toml
[dependencies]
lin_os = { pkg = "lin-community/lin-os", version = "^0.2.1" }
fs_bare = { pkg = "lin-community/fs-bare", version = "^0.2.1" }
net_bare = { pkg = "lin-community/net-bare", version = "^0.2.1" }
rtos = { pkg = "lin-community/rtos", version = "^0.2.1" }
```

## 基准测试（`Lin 0.22.0`，`aarch64-macos`，`--opt speed`）

使用 `lin bench --opt speed --time 100ms --samples 3 .` 实测结果：

| 基准项 | 中位数 | 均值 | B/op | allocs/op |
|---|---:|---:|---:|---:|
| `BenchOsPageTableMapTranslateUnmap` | `2.4 us` | `2.3 us` | `0 B` | `0` |
| `BenchOsSyscallDispatch` | `23.1 us` | `23.3 us` | `0 B` | `0` |
| `BenchOsVfsReadWrite` | `192.1 us` | `191.8 us` | `0 B` | `0` |

## 跨目标验证

以下全部 4 个裸机目标与宿主测试（含 `--opt speed` 与 `--race`）均以 `0` 警告通过：
- `--bare --target x86_64-none`
- `--bare --target aarch64-none`
- `--bare --target riscv64-none`
- `--bare --target loongarch64-none`
- `native --include-tests`

## 许可证

采用 Apache License 2.0 许可协议，详见 [LICENSE](LICENSE)。
