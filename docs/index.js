(() => {
  "use strict";

  const THEME_KEY = "lin-doc-theme";
  const root = document.documentElement;
  const isZh = root.dataset.defaultLang === "zh" || root.lang.toLowerCase().startsWith("zh");

  // Theme toggle
  const themeBtn = document.getElementById("themeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch {}
    });
  }

  // Mobile nav toggle
  const menuBtn = document.getElementById("menuBtn");
  const mainNav = document.getElementById("mainNav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", () => {
      const open = !mainNav.classList.contains("open");
      mainNav.classList.toggle("open", open);
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    mainNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Copy helpers
  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    if (btn) {
      const label = btn.querySelector("[data-copy-label]");
      const orig = label ? label.textContent : null;
      if (label) {
        label.textContent = isZh ? "已复制" : "Copied";
        setTimeout(() => { label.textContent = orig; }, 1400);
      }
    }
  }

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const text = btn.getAttribute("data-copy") || "";
      if (text) copyText(text, btn);
    });
  });

  // Domain Interactive Proof Block: PAL-47 Layer & Syscall Capability Map
  const titleEl = document.getElementById("palLayerTitle");
  const descEl = document.getElementById("palLayerDesc");
  const modEl = document.getElementById("palLayerMod");
  const domEl = document.getElementById("palLayerDomains");
  const guardEl = document.getElementById("palLayerGuards");
  const archNoteEl = document.getElementById("palArchNote");
  const badgesEl = document.getElementById("palBadges");
  const cmdEl = document.getElementById("palVerifyCmd");
  const copyCmdBtn = document.getElementById("copyPalCmd");

  if (titleEl && cmdEl) {
    const ARCHS = {
      "x86_64-none": {
        kind: "ArchKind.X86_64",
        paging: "4-level (48-bit, USER_ADDR_MAX_48)",
        boot: "UEFI / Multiboot2 / ACPI + GOP",
        irqGapEn: "APIC/IOAPIC IRQ delivery & real UEFI/QEMU boot unverified (S-ready software state).",
        irqGapZh: "APIC/IOAPIC 硬件中断投递与真实 UEFI/QEMU 引导尚未在 0.2.1 实测（软件态 S-ready）。"
      },
      "aarch64-none": {
        kind: "ArchKind.Aarch64",
        paging: "4-level (48-bit, USER_ADDR_MAX_48)",
        boot: "UEFI / DeviceTree (FDT) + GOP",
        irqGapEn: "GICv2/v3 hardware IRQ delivery & real ARM64 MMU page walk unverified (S-ready).",
        irqGapZh: "GICv2/v3 硬件中断投递与真实 ARM64 MMU 页表遍历尚未在 0.2.1 实测（软件态 S-ready）。"
      },
      "riscv64-none": {
        kind: "ArchKind.Riscv64",
        paging: "Sv39 (3-level 39-bit, USER_ADDR_MAX_SV39)",
        boot: "DirectBoot / DeviceTree (FDT)",
        irqGapEn: "PLIC/CLINT hardware interrupts & real Sv39 SATP execution unverified (S-ready).",
        irqGapZh: "PLIC/CLINT 硬件中断与真实 Sv39 SATP 硬件执行尚未在 0.2.1 实测（软件态 S-ready）。"
      },
      "loongarch64-none": {
        kind: "ArchKind.LoongArch64",
        paging: "4-level (48-bit, USER_ADDR_MAX_48)",
        boot: "UEFI / FDT / DirectBoot",
        irqGapEn: "EXTIOI hardware IRQ routing & physical LoongArch64 boot unverified (S-ready).",
        irqGapZh: "EXTIOI 硬件中断路由与真实 LoongArch64 裸机引导尚未在 0.2.1 实测（软件态 S-ready）。"
      }
    };

    const LAYERS = {
      L0: {
        en: {
          title: "L0 · lin_os.arch — Boot, Trap, MMU Flags & SMP Leaf",
          desc: "Zero-dependency leaf layer defining 4-arch BootInfo (64 mmap regions, 512 B cmdline, ACPI/FDT/GOP, OTA A/B rollback slots), 64-vector TrapTable, hardware-neutral MmuFlags/IommuDomain, and SMP CpuLocal/IrqSpinLock.",
          domains: "0x50xx Dev/IRQ (SYS_DEV_IRQ_STATS/ENABLE/DISABLE) · Maps OsError -> LIN_PAL_ERR_*",
          guards: "Zero upward imports; canonical address & alignment checks; IRQ-masked IrqSpinLock."
        },
        zh: {
          title: "L0 · lin_os.arch — 引导、陷阱、MMU 标志与 SMP 叶子层",
          desc: "零上游依赖的叶子层，定义 4 架构 BootInfo（64 条内存映射、512 B 命令行、ACPI/FDT/GOP、OTA A/B 回滚槽）、64 向量 TrapTable、硬件无关 MmuFlags/IommuDomain 与 SMP CpuLocal/IrqSpinLock。",
          domains: "0x50xx 设备/IRQ（SYS_DEV_IRQ_STATS/ENABLE/DISABLE）· 映射 OsError -> LIN_PAL_ERR_*",
          guards: "零反向导入；规范地址与对齐校验；关中断自旋锁 IrqSpinLock。"
        },
        mods: "src/arch/{error,boot,trap,mmu,smp}.lin",
        badges: ["@file:NoGC", "0 unsafe", "64-vec TrapTable", "OTA A/B Slots"]
      },
      L1: {
        en: {
          title: "L1 · lin_os.mm — Dynamic Frames, PageTable, Slab & Uaccess",
          desc: "Coalescing FrameAllocator (runtime AddManagedRegion, fail-closed OOM), 4-level & Sv39 PageTable + 256-node PtNodePool, frame-backed 4-class DynamicSlab (64/256/1024/4096 B), and atomic CopyFromUser/CopyToUser.",
          domains: "0x00xx Mem (SYS_MEM_ALLOC_FRAME, MAP, UNMAP, PROTECT, STATS) · PAL Tier 0 (alloc/free)",
          guards: "Default W^X rejection (WxViolation); guard pages; null/kernel-half/wraparound fail-closed uaccess."
        },
        zh: {
          title: "L1 · lin_os.mm — 动态页帧、可扩展页表、Slab 与用户态访存",
          desc: "动态合并物理帧分配器（支持 AddManagedRegion 与 fail-closed OOM）、4 级/Sv39 页表与 256 外部节点池 PtNodePool、物理帧支撑的 4 级 DynamicSlab（64/256/1024/4096 B）及原子 CopyFromUser/CopyToUser。",
          domains: "0x00xx 内存域（ALLOC_FRAME/MAP/UNMAP/PROTECT/STATS）· PAL Tier 0（alloc/free）",
          guards: "默认 W^X 强制拦截；守卫页保护；拦截空指针、内核半区、回绕溢出与只读写入。"
        },
        mods: "src/mm/{frame,pagetable,pagetable_flags,pagetable_pool,slab,uaccess}.lin",
        badges: ["@file:NoGC", "W^X Enforced", "Guard Pages", "2.4 us PT bench (0 B)"]
      },
      L2: {
        en: {
          title: "L2 · lin_os.cap & lin_os.hal — Capability Table, HAL Traits & ShmRing",
          desc: "Per-process 64-slot HandleTable with R|W|X|GRANT|REVOKE rights, monotonic attenuation, cascading revocation, and CloseAllForOwner; hardware-neutral BlockDevice/NetDevice/VfsOps/DisplaySurface traits and framed SPSC ShmRing.",
          domains: "0x40xx IPC/Cap (SYS_CAP_INSERT/GRANT/REVOKE/CLOSE, SYS_IPC_RING_PUSH/POP) · 0x60xx Gfx",
          guards: "Monotonic grant attenuation (cannot amplify rights); generation tags stop stale handle reuse."
        },
        zh: {
          title: "L2 · lin_os.cap & lin_os.hal — 能力句柄表、HAL 契约与共享环",
          desc: "进程级 64 槽位 HandleTable（R|W|X|GRANT|REVOKE、单调衰减授予、级联撤销、进程退出 CloseAllForOwner），以及 BlockDevice/NetDevice/VfsOps/DisplaySurface HAL 契约与定帧 SPSC ShmRing。",
          domains: "0x40xx IPC/能力域（CAP_INSERT/GRANT/REVOKE/CLOSE、IPC_RING_PUSH/POP）· 0x60xx 图形域",
          guards: "单调衰减授权禁止提权；代际号校验阻止释放后复用与悬挂句柄访问。"
        },
        mods: "src/cap/handle.lin · src/hal/{traits,shm_ring}.lin",
        badges: ["@file:NoGC", "R|W|X|GRANT|REVOKE", "Cascading Revoke", "SPSC ShmRing"]
      },
      L3: {
        en: {
          title: "L3 · lin_os.drivers — UART Console, Block & NIC Adapters",
          desc: "Zero-GC serial UART ring console plus RAM/VirtIO block and loopback/VirtIO NIC drivers implementing fs_bare.BlockDevice and net_bare.NetDevice directly with zero duplicated stack code.",
          domains: "0x50xx Dev/DMA (SYS_DEV_MMIO_INFO, SYS_DEV_DMA_ALLOC) · PAL Tier 0 console_read/write",
          guards: "Strict bounds validation on block/NIC rings; clean DIP adapter boundary to fs-bare & net-bare."
        },
        zh: {
          title: "L3 · lin_os.drivers — UART 串口、块设备与网卡驱动适配",
          desc: "零 GC 串口环形缓冲控制台，以及直接实现 fs_bare.BlockDevice 与 net_bare.NetDevice 的 RAM/VirtIO 块驱动与回环/VirtIO 网卡驱动，零重复造轮子。",
          domains: "0x50xx 设备/DMA 域（MMIO_INFO、DMA_ALLOC）· PAL Tier 0 串口读写",
          guards: "块与网卡环形缓冲严格越界保护；通过 DIP 边界直接复用 fs-bare 与 net-bare。"
        },
        mods: "src/drivers/{uart,blk,nic}.lin",
        badges: ["@file:NoGC", "fs_bare.BlockDevice", "net_bare.NetDevice", "UartConsole"]
      },
      L4: {
        en: {
          title: "L4 · lin_os.vfs — VfsRouter (fs-bare@0.2.1) & Long-Path TmpFs",
          desc: "Capability-checked FdTable and VfsRouter mounting lin-community/fs-bare@0.2.1 COW filesystem at / plus /dev/*, /proc/*, and 512 B long-path quota-enforced TmpFs.",
          domains: "0x10xx VFS (OPEN..SYNC) · PAL Tier 1 FS (11/11 symbols wired: open..sync)",
          guards: "Rejects relative paths, '..' traversal, NUL/control bytes, and enforces per-FD O_RDONLY/O_WRONLY caps."
        },
        zh: {
          title: "L4 · lin_os.vfs — 挂载 fs-bare@0.2.1 的 VfsRouter 与长路径 TmpFs",
          desc: "带能力校验的 FdTable 与 VfsRouter，在根路径 / 挂载 lin-community/fs-bare@0.2.1 COW 块文件系统，提供 /dev/*、/proc/* 以及支持 512 B 路径与配额限制的 TmpFs。",
          domains: "0x10xx VFS 域（OPEN..SYNC）· PAL Tier 1 文件系统（11/11 符号全部接通）",
          guards: "拒绝相对路径、'..' 路径穿越与控制字符；按 FD 强制校验读写能力位。"
        },
        mods: "src/vfs/{path,fd,tmpfs,vfs}.lin · reuses fs-bare@0.2.1",
        badges: ["@file:NoGC", "fs-bare@0.2.1", "512 B TmpFs", "PAL FS 11/11"]
      },
      L5: {
        en: {
          title: "L5 · lin_os.kernel — 6-Stage Boot, Domain Syscalls, PAL-47 & L0 Shell",
          desc: "Orchestrates LinKernel.Boot across all layers, v2.0 domain syscalls (0x00xx..0x60xx), 47-symbol PAL-47 shell (30 wired + 17 reserved -38), L0 rescue shell, rtos@0.2.1 scheduler, and net-bare@0.2.1 TCP/IP stack.",
          domains: "0x20xx Proc/Futex · 0x30xx Net · PAL-47 (Tier 0:10, FS:11, Proc:9, Threads:7, Net:10)",
          guards: "Unimplemented PAL symbols fail closed with LIN_PAL_ERR_UNSUPPORTED (-38); 0 B syscall dispatch."
        },
        zh: {
          title: "L5 · lin_os.kernel — 6 阶段引导、分域系统调用、PAL-47 与 L0 Shell",
          desc: "串联全部下层完成 6 阶段 LinKernel.Boot、v2.0 分域系统调用（0x00xx..0x60xx）、47 符号 PAL-47 契约（30 接通 + 17 预留返回 -38）、L0 急救 Shell，并复用 rtos@0.2.1 与 net-bare@0.2.1。",
          domains: "0x20xx 进程/Futex · 0x30xx 网络 · PAL-47（Tier 0:10、FS:11、Proc:9、Threads:7、Net:10）",
          guards: "未接通 PAL 符号 fail-closed 返回 LIN_PAL_ERR_UNSUPPORTED (-38)；系统调用分发 0 字节分配。"
        },
        mods: "src/kernel/{syscall,pal,pal_dispatch,shell,kernel_shell,kernel_sys,kernel}.lin",
        badges: ["@file:NoGC", "rtos@0.2.1", "net-bare@0.2.1", "PAL-47 (30/47 live)"]
      }
    };

    let activeLayer = "L5";
    let activeArch = "x86_64-none";

    const layerBtns = document.querySelectorAll("[data-layer]");
    const archBtns = document.querySelectorAll("[data-arch]");

    function render() {
      const layer = LAYERS[activeLayer];
      const arch = ARCHS[activeArch];
      if (!layer || !arch) return;
      const copy = isZh ? layer.zh : layer.en;

      titleEl.textContent = copy.title;
      if (descEl) descEl.textContent = copy.desc;
      if (modEl) modEl.textContent = layer.mods;
      if (domEl) domEl.textContent = copy.domains;
      if (guardEl) guardEl.textContent = copy.guards;
      if (archNoteEl) {
        archNoteEl.textContent = `${arch.kind} · ${arch.paging} · ${arch.boot} — ${isZh ? arch.irqGapZh : arch.irqGapEn}`;
      }

      if (badgesEl) {
        badgesEl.innerHTML = "";
        layer.badges.forEach((b) => {
          const span = document.createElement("span");
          span.className = "posture-badge";
          span.textContent = b;
          badgesEl.appendChild(span);
        });
        const archBadge = document.createElement("span");
        archBadge.className = "posture-badge cyan";
        archBadge.textContent = activeArch;
        badgesEl.appendChild(archBadge);

        const gapBadge = document.createElement("span");
        gapBadge.className = "posture-badge warn";
        gapBadge.textContent = isZh ? "软件态 S-ready（未真机引导）" : "Software-State S-ready (No HW Boot)";
        badgesEl.appendChild(gapBadge);
      }

      const verifyCmd = [
        `# 1. Bare-metal zero-warning static check (${activeArch})`,
        `lin check --bare --target ${activeArch} --deny-warnings`,
        ``,
        `# 2. Native host unit, fault-isolation & race suites`,
        `lin test --no-cache`,
        `lin test --no-cache --opt speed`,
        `lin test --no-cache --race`
      ].join("\n");

      cmdEl.textContent = verifyCmd;
      if (copyCmdBtn) copyCmdBtn.setAttribute("data-copy", verifyCmd);
    }

    layerBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeLayer = btn.getAttribute("data-layer") || "L5";
        layerBtns.forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    archBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeArch = btn.getAttribute("data-arch") || "x86_64-none";
        archBtns.forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    render();
  }
})();
