"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/week", label: "Week", icon: "📅" },
  { href: "/recipes", label: "Recipes", icon: "📖" },
  { href: "/list", label: "List", icon: "🛒" },
  { href: "/more", label: "More", icon: "☰" },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => {
          const active = path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                className={`flex flex-col items-center gap-0.5 py-2 text-xs ${active ? "text-brand font-semibold" : "text-stone-500"}`}
              >
                <span className="text-xl" aria-hidden>
                  {tab.icon}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Page({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          {action}
        </header>
        {children}
      </main>
      <TabBar />
    </>
  );
}
