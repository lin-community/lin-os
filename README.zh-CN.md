# lin-os

[English](README.md) | 简体中文

采用严格无环分层 DAG 架构（零循环导入）的纯 Lin 零 GC 微内核操作系统与 Unikernel 骨架。直接复用 `fs-bare`（COW 块文件系统）、`net-bare`（裸机 TCP/IP 协议栈）与 `rtos`（确定性 O(1) 优先级调度器），零重复实现文件系统、网络协议栈或任务调度器。要求 Lin `>=0.22.0`。

> **验证范围说明**：全部内核子系统——引导信息描述符、4 级/Sv39 虚拟页表、物理帧/Slab/Bump 分配器、VirtIO/RAM/Loopback 驱动、挂载 `fs-bare` 的 VFS、`net-bare` 环回网络、`rtos` 调度器、系统调用与交互式 Shell——均已通过离线端到端全链路测试，并以 `0` 警告通过 `--bare`、`aarch64-none --bare`、`riscv64-none --bare`、`wasm32-wasi`、`x86_64-linux`、`aarch64-linux` 与宿主测试检查。真实 QEMU 固件/硬件引导镜像验证计划在 Phase B Gate 7 完成。

## 分层无环 DAG 架构（零循环导入）

```text
Layer 5 (门面层):   lin_os           (src/lin_os.lin)
                      │
Layer 4 (内核层):   lin_os.kernel    (src/kernel/{syscall,shell,kernel}.lin)
                      │               └─ 直接复用 rtos.Kernel 与 net_bare.NetStack
Layer 3 (VFS 层):   lin_os.vfs       (src/vfs/{path,fd,vfs}.lin)
                      │               └─ 在 / 挂载 fs_bare.FsBare
Layer 2 (驱动层):   lin_os.drivers   (src/drivers/{uart,blk,nic}.lin)
                      │               └─ 直接实现 fs_bare.BlockDevice 与 net_bare.NetDevice
Layer 1 (内存层):   lin_os.mm        (src/mm/{frame,pagetable,slab}.lin)
                      │
Layer 0 (叶子层):   lin_os.arch      (src/arch/{error,boot,trap}.lin)
```

- **100% `@file:NoGC` 内核核心**：全部 6 层非测试源码均启用 `@file:NoGC`，纯 Lin 零堆分配、零外部 FFI 与原生库依赖。
- **严格复用（零重复造轮子）**：
  - 存储：基于 `RamBlockDevice` / `VirtioBlkDriver` / `KernelBlockDevice` 实现 `fs_bare.BlockDevice`，直接在根路径 `/` 挂载 `lin-community/fs-bare`。
  - 网络：基于 `LoopbackNicDriver` / `VirtioNetDriver` / `KernelNetDevice` 实现 `net_bare.NetDevice`，直接驱动 `lin-community/net-bare`。
  - 调度：通过 `KernelIrqController`（`rtos.IrqController`）、`KernelSystemClock`（`rtos.SystemClock`）与 `KernelContextHook`（`rtos.ContextHook`）直接运行 `lin-community/rtos`。

## 核心子系统

- **`lin_os.arch`**：支持 UEFI / Multiboot2 / DeviceTree 的 `BootInfo` 校验器（防重叠物理内存映射、帧缓冲与 UART 串口描述符），以及抽象 x86_64 IDT、AArch64 `VBAR_EL1` 与 RISC-V `stvec` 的 64 向量 `TrapTable`。
- **`lin_os.mm`**：
  - `FrameAllocator`：4 KiB 物理页帧位图分配器（支持 `FromBootInfo` 自动保留内核镜像区、连续帧分配、重复释放与对齐检测）。
  - `PageTable`：严格按 9 位 VPN 逐级寻址的虚拟页表映射器，同时支持 **4 级 48 位**（x86_64/AArch64）与 **Sv39 39 位**（RISC-V），具备 R/W/X/U 权限检查、默认 W^X 强制保护、非映射守卫页（`GuardPageFault`）、`ProtectPage`、`UnmapPage` 与 TLB 刷新计数。
  - `BumpAllocator` 与 `KernelSlab`：有界早期启动 Bump 内存区（4 KiB）与两级 Slab 分配器（64 B + 256 B），支持释放清零与重复释放防护。
- **`lin_os.drivers`**：`UartConsole` 串口收发环形缓冲、`RamBlockDevice` 与 `VirtioBlkDriver`（`fs_bare.BlockDevice`），以及 `LoopbackNicDriver` 与 `VirtioNetDriver`（`net_bare.NetDevice`，支持 12 字节 `virtio_net_hdr_v1` 帧头）。
- **`lin_os.vfs`**：严格路径规范化（`NormalizePath` 拒绝相对路径、`..` 目录穿越、反斜杠与控制字符）、带能力权限控制的 `FdTable`（预打开指向 `/dev/console` 的标准 FD `0`/`1`/`2`），以及统一挂载 `fs-bare` 根文件系统（`/`）与 `/dev/console`、`/dev/null`、`/proc/uptime`、`/proc/meminfo` 的 `VfsRouter`。
- **`lin_os.kernel`**：确定性 6 阶段 `LinKernel.Boot` 引导流程、统一系统调用分发器（`SysRead`、`SysWrite`、`SysOpen`、`SysClose`、`SysYield`、`SysNetSend`、`SysNetRecv`、`SysGetPid`、`SysUptime`、`SysMkdir`、`SysUnlink`），以及零 GC 交互式 Shell（`uname`、`mem`、`ls`、`cat`、`write`、`netstat`、`ps`、`halt`、`help`）。

## 使用示例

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

## 基准测试

在 `aarch64-macos`（`lin 0.22.0-dev`）下运行 `lin bench --samples 3 --time 150ms .` 实测结果：

| Benchmark | 中位数 | 均值 | B/op | allocs/op |
| :--- | ---: | ---: | ---: | ---: |
| `BenchOsPageTableMapTranslateUnmap` | `12.0 us` | `12.1 us` | `0 B` | `0` |
| `BenchOsSyscallDispatch` | `22.5 us` | `29.5 us` | `0 B` | `0` |
| `BenchOsVfsReadWrite` | `337.1 us` | `345.4 us` | `0 B` | `0` |

## 跨目标验证

以下全部 7 个目标均以 `0` 警告通过 `lin check --deny-warnings`：
- `--bare`
- `--bare --target aarch64-none`
- `--bare --target riscv64-none`
- `--target wasm32-wasi`
- `native --include-tests`
- `--target x86_64-linux`
- `--target aarch64-linux`

## 许可证

采用 Apache License 2.0 许可协议，详见 [LICENSE](LICENSE)。
