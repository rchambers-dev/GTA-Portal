import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, openSync, readFileSync, unlinkSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("sidebar expand layout", () => {
  it("keeps icon rows, section titles, and the footer pinned while the rail opens and closes", async () => {
    const chrome = await launchChrome();
    try {
      const layout = await measureStableLayout(chrome);
      expect(layout.collapsed.panelWidth).toBe(layout.collapsedWidth);
      expect(layout.collapsed.overflowX).toBe(false);
      expect(layout.collapsed.iconCenterDelta).toBeLessThan(1.5);
      expect(layout.collapsed.labelWhiteSpace).toBe("normal");
      expect(layout.collapsed.labelOpacity).toBe("0");
      expect(layout.collapsed.footerOpacity).toBe("0");
      expect(layout.collapsed.longLineCount).toBeGreaterThan(1);
      expect(layout.collapsed.ellipsis).toBe(false);

      expect(layout.hovered.panelWidth).toBe(layout.expandedWidth);
      expect(layout.hovered.labelOpacity).toBe("1");
      expect(layout.hovered.footerOpacity).toBe("1");
      expect(layout.hovered.longLineCount).toBeGreaterThan(1);
      expect(layout.hovered.ellipsis).toBe(false);
      expect(sameRows(layout.collapsed, layout.hovered)).toBe(true);
      expect(sameRows(layout.collapsed, layout.midExpand)).toBe(true);
      expect(sameRows(layout.collapsed, layout.afterLeave)).toBe(true);
      expect(sameRows(layout.collapsed, layout.focused)).toBe(true);

      expect(Math.abs(layout.hovered.footerHeight - layout.collapsed.footerHeight)).toBeLessThan(1);
      expect(Math.abs(layout.hovered.navHeight - layout.collapsed.navHeight)).toBeLessThan(1);
      expect(layout.scrolledTop).toBeGreaterThan(0);
      expect(Math.abs(layout.scrolledHover.scrollTop - layout.scrolledTop)).toBeLessThan(1);
      expect(Math.abs(layout.scrolledLeave.scrollTop - layout.scrolledTop)).toBeLessThan(1);
      expect(sameRows(layout.scrolled, layout.scrolledHover)).toBe(true);

      expect(layout.mentor.collapsed.sectionOpacity).toBe("0");
      expect(layout.mentor.hovered.sectionOpacity).toBe("1");
      expect(layout.mentor.collapsed.sectionHeight).toBeGreaterThan(8);
      expect(Math.abs(layout.mentor.hovered.sectionHeight - layout.mentor.collapsed.sectionHeight)).toBeLessThan(1);
      expect(sameRows(layout.mentor.collapsed, layout.mentor.hovered)).toBe(true);
      expect(sameRows(layout.mentor.collapsed, layout.mentor.afterLeave)).toBe(true);

      expect(layout.mobile.collapsed.panelWidth).toBe(layout.collapsedWidth);
      expect(layout.mobile.hovered.slotWidth).toBe(layout.expandedWidth);
      expect(sameRows(layout.mobile.collapsed, layout.mobile.hovered)).toBe(true);
    } finally {
      await chrome.close();
    }
  }, 45000);
});

type RowSnapshot = {
  panelWidth: number;
  slotWidth: number;
  overflowX: boolean;
  iconCenterDelta: number;
  labelWhiteSpace: string;
  labelOpacity: string;
  sectionOpacity: string;
  footerOpacity: string;
  longLineCount: number;
  ellipsis: boolean;
  sectionHeight: number;
  footerHeight: number;
  navHeight: number;
  scrollTop: number;
  iconTops: number[];
  rowHeights: number[];
};

function sameRows(before: RowSnapshot, after: RowSnapshot) {
  if (before.iconTops.length !== after.iconTops.length) return false;
  return before.iconTops.every((top, index) => Math.abs(top - after.iconTops[index]) < 1)
    && before.rowHeights.every((height, index) => Math.abs(height - after.rowHeights[index]) < 1);
}

async function measureStableLayout(chrome: ChromeSession) {
  const tokens = readFileSync(path.join(process.cwd(), "src/styles/tokens.css"), "utf8");
  const css = readFileSync(path.join(process.cwd(), "src/shell/SidebarNavigation.module.css"), "utf8");
  const dir = await mkdtemp(path.join(tmpdir(), "sidebar-stable-"));
  const htmlPath = path.join(dir, "index.html");
  await writeFile(htmlPath, page(tokens, css));
  await chrome.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await chrome.send("Page.enable");
  const loaded = chrome.once("Page.loadEventFired");
  await chrome.send("Page.navigate", { url: `file://${htmlPath}` });
  await loaded;

  const evalJs = async (expression: string) => {
    const result = (await chrome.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })) as { result?: { value?: unknown }; exceptionDetails?: unknown };
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result?.value;
  };
  const read = (slotId: string) => evalJs(`measure(${JSON.stringify(slotId)})`) as Promise<RowSnapshot>;
  const mouse = async (x: number, y: number) => {
    await chrome.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", clickCount: 0 });
  };
  const hoverSlot = async (slotId: string) => {
    const point = (await evalJs(`(() => { const r = document.getElementById(${JSON.stringify(slotId)}).getBoundingClientRect(); return { x: r.x + 18, y: r.y + 36 }; })()`)) as {
      x: number;
      y: number;
    };
    await mouse(point.x, point.y);
  };

  const collapsedWidth = Number(await evalJs(`document.getElementById("collapsedProbe").offsetWidth`));
  const expandedWidth = Number(await evalJs(`document.getElementById("expandedProbe").offsetWidth`));
  const collapsed = await read("manageSlot");

  await hoverSlot("manageSlot");
  await evalJs("new Promise((resolve) => setTimeout(resolve, 80))");
  const midExpand = await read("manageSlot");
  await evalJs("new Promise((resolve) => setTimeout(resolve, 220))");
  const hovered = await read("manageSlot");

  await mouse(900, 40);
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const afterLeave = await read("manageSlot");

  await evalJs(`document.getElementById("manageFocus").focus()`);
  await evalJs("new Promise((resolve) => setTimeout(resolve, 220))");
  const focused = await read("manageSlot");
  await evalJs(`document.getElementById("manageFocus").blur()`);
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");

  await evalJs(`document.querySelector("#manageSlot .nav").scrollTop = 48`);
  const scrolledTop = Number(await evalJs(`document.querySelector("#manageSlot .nav").scrollTop`));
  const scrolled = await read("manageSlot");
  await hoverSlot("manageSlot");
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const scrolledHover = await read("manageSlot");
  await mouse(900, 40);
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const scrolledLeave = await read("manageSlot");

  const mentorCollapsed = await read("mentorSlot");
  await hoverSlot("mentorSlot");
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const mentorHovered = await read("mentorSlot");
  await mouse(900, 40);
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const mentorAfterLeave = await read("mentorSlot");

  await chrome.send("Emulation.setDeviceMetricsOverride", {
    width: 400,
    height: 800,
    deviceScaleFactor: 1,
    mobile: true,
  });
  const reloaded = chrome.once("Page.loadEventFired");
  await chrome.send("Page.reload");
  await reloaded;
  await mouse(360, 700);
  const mobileCollapsed = await read("manageSlot");
  await hoverSlot("manageSlot");
  await evalJs("new Promise((resolve) => setTimeout(resolve, 260))");
  const mobileHovered = await read("manageSlot");

  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  return {
    collapsedWidth,
    expandedWidth,
    collapsed,
    scrolledTop,
    scrolled,
    scrolledHover,
    scrolledLeave,
    midExpand,
    hovered,
    afterLeave,
    focused,
    mentor: {
      collapsed: mentorCollapsed,
      hovered: mentorHovered,
      afterLeave: mentorAfterLeave,
    },
    mobile: {
      collapsed: mobileCollapsed,
      hovered: mobileHovered,
    },
  };
}

function page(tokens: string, css: string) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
${tokens}
${css}
html, body { margin: 0; height: 100%; overflow: hidden; }
#manageSlot { position: absolute; top: 0; left: 0; height: 28rem; }
#mentorSlot { position: absolute; top: 0; left: 360px; height: 28rem; }
</style></head><body>
<div id="collapsedProbe" style="position:absolute;width:var(--sidebar-collapsed-width)"></div>
<div id="expandedProbe" style="position:absolute;width:var(--sidebar-width)"></div>
${managementRail()}
${mentorRail()}
<script>
function measure(slotId) {
  const slot = document.getElementById(slotId);
  const panel = slot.querySelector(".sidebar");
  const nav = slot.querySelector(".nav");
  const section = slot.querySelector(".sectionTitle");
  const footer = slot.querySelector(".footer");
  const longLabel = slot.querySelector("[data-long-label]");
  const icons = [...slot.querySelectorAll(".icon")];
  const rows = [...slot.querySelectorAll(".categoryButton, .categoryButtonOpen, .link, .linkActive")];
  const range = document.createRange();
  range.selectNodeContents(longLabel);
  const panelBox = panel.getBoundingClientRect();
  const firstIcon = icons[0].getBoundingClientRect();
  return {
    panelWidth: panel.offsetWidth,
    slotWidth: slot.offsetWidth,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    iconCenterDelta: Math.abs((firstIcon.left + firstIcon.width / 2) - (panelBox.left + Math.min(panelBox.width, 72) / 2)),
    labelWhiteSpace: getComputedStyle(longLabel).whiteSpace,
    labelOpacity: getComputedStyle(longLabel).opacity,
    sectionOpacity: section ? getComputedStyle(section).opacity : "0",
    footerOpacity: getComputedStyle(footer).opacity,
    longLineCount: range.getClientRects().length,
    ellipsis: getComputedStyle(longLabel).textOverflow === "ellipsis",
    sectionHeight: section ? section.getBoundingClientRect().height : 0,
    footerHeight: footer.getBoundingClientRect().height,
    navHeight: nav.getBoundingClientRect().height,
    scrollTop: nav.scrollTop,
    iconTops: icons.map((icon) => icon.getBoundingClientRect().top),
    rowHeights: rows.map((row) => row.getBoundingClientRect().height),
  };
}
</script>
</body></html>`;
}

function managementRail() {
  return `<div id="manageSlot" class="sidebarSlot"><aside class="sidebar"><div class="sidebarInner">
    <div class="brand"><span class="logoMark"></span><div class="brandText"><p class="brandTitle">GTA Apprenticeship</p></div></div>
    <nav class="nav">
      <div class="section"><ul class="list">
        <li><a id="manageFocus" class="link" href="#"><span class="icon">▣</span><span class="label">Management Dashboard</span></a></li>
      </ul></div>
      <div class="section sectionGroup">
        <button type="button" class="categoryButton"><span class="icon">▸</span><span class="categoryLabel">Marketing &amp; Recruitment</span><span class="chevronTrail">›</span></button>
      </div>
      <div class="section sectionGroup">
        <button type="button" class="categoryButtonOpen"><span class="icon">▾</span><span class="categoryLabel">Apprenticeship Management</span><span class="chevronTrail">‹</span></button>
        <ul class="list">
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Apprenticeships</span></a></li>
          <li><a class="linkActive" href="#"><span class="icon">•</span><span class="label" data-long-label>Apprentice funding (RPL / KSB)</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Programme Builder</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Course Builder</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Teaching Groups</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Apprentice Enrolments</span></a></li>
        </ul>
      </div>
    </nav>
    <div class="footer"><p class="version">GTA Portal</p></div>
  </div></aside></div>`;
}

function mentorRail() {
  return `<div id="mentorSlot" class="sidebarSlot"><aside class="sidebar"><div class="sidebarInner">
    <div class="brand"><span class="logoMark"></span><div class="brandText"><p class="brandTitle">GTA Apprenticeship</p></div></div>
    <nav class="nav">
      <div class="section">
        <p class="sectionTitle">Staff Workspace</p>
        <ul class="list">
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Dashboard</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label" data-long-label>Teaching Schedule</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Programme delivery</span></a></li>
        </ul>
      </div>
      <div class="section">
        <p class="sectionTitle">Overview</p>
        <ul class="list">
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Lifecycle Board</span></a></li>
          <li><a class="link" href="#"><span class="icon">•</span><span class="label">Progress Monitoring</span></a></li>
        </ul>
      </div>
    </nav>
    <div class="footer"><p class="version">GTA Portal</p></div>
  </div></aside></div>`;
}

type ChromeSession = {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  once(method: string): Promise<void>;
  close(): Promise<void>;
};

async function launchChrome(): Promise<ChromeSession> {
  await acquireChromeLock();
  const dir = await mkdtemp(path.join(tmpdir(), "stable-chrome-"));
  const port = 22000 + Math.floor(Math.random() * 20000);
  const chrome = spawn(
    "google-chrome",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${path.join(dir, "profile")}`,
      "--no-first-run",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  try {
    await waitForChrome(port);
    const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
      type: string;
      webSocketDebuggerUrl: string;
    }[];
    const pageTarget = pages.find((entry) => entry.type === "page");
    if (!pageTarget) throw new Error("Chrome opened without a page");
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("Chrome debugger connection failed"));
    });
    let seq = 0;
    const pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>();
    const events: ((message: { method?: string }) => void)[] = [];
    ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        method?: string;
        result?: Record<string, unknown>;
        error?: { message: string };
      };
      if (message.id && pending.has(message.id)) {
        const waiter = pending.get(message.id)!;
        pending.delete(message.id);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result ?? {});
      } else {
        for (const notify of [...events]) notify(message);
      }
    };
    return {
      send(method, params = {}) {
        const id = ++seq;
        return new Promise((resolve, reject) => {
          pending.set(id, { resolve, reject });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      once(method) {
        return new Promise((resolve) => {
          const notify = (message: { method?: string }) => {
            if (message.method !== method) return;
            events.splice(events.indexOf(notify), 1);
            resolve();
          };
          events.push(notify);
        });
      },
      async close() {
        ws.close();
        await stopChrome(chrome);
        await rm(dir, { recursive: true, force: true }).catch(() => undefined);
        releaseChromeLock();
      },
    };
  } catch (error) {
    await stopChrome(chrome);
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    releaseChromeLock();
    throw error;
  }
}

const chromeLock = path.join(tmpdir(), "gta-portal-chrome-test.lock");

async function acquireChromeLock() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      closeSync(openSync(chromeLock, "wx"));
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Chrome test lock timed out");
}

function releaseChromeLock() {
  try {
    unlinkSync(chromeLock);
  } catch {
    // The other Chrome test may already have released a stale lock.
  }
}

async function waitForChrome(port: number) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) return;
    } catch {
      // Chrome is still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Chrome did not start");
}

async function stopChrome(chrome: ChildProcess) {
  if (chrome.exitCode !== null) return;
  chrome.kill("SIGKILL");
  await new Promise((resolve) => chrome.once("exit", resolve));
}
