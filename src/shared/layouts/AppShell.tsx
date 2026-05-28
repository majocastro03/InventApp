import type { ComponentChildren } from "preact";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: ComponentChildren }) {
  return (
    <div class="flex h-screen w-screen overflow-hidden bg-bg text-fg">
      <Sidebar />
      <div class="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main class="flex-1 overflow-y-auto px-8 py-7">
          <div class="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
