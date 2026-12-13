"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: "/week", label: "Week", icon: "calendar" },
  { href: "/recipes", label: "Recipes", icon: "book" },
  { href: "/list", label: "List", icon: "cart" },
  { href: "/more", label: "More", icon: "menu" },
];

/** A floating dock. The open tab grows into a bright pill with its name; the others show their icon. */
export function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ul className="mx-auto flex h-16 max-w-xl items-center gap-1 rounded-full bg-surface px-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
        {TABS.map((tab) => {
          const active = path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className={active ? "flex-[1.5]" : "flex-1"}>
              <Link
                href={tab.href}
                aria-label={tab.label}
                aria-current={active ? "page" : undefined}
                className={`flex h-13 items-center justify-center gap-1.5 rounded-full text-sm font-bold ${
                  active ? "bg-brand text-night" : "text-stone-600"
                }`}
              >
                <Icon name={tab.icon} size={22} />
                {active && <span>{tab.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const TONES = { brand: "text-brand", coral: "text-coral", pink: "text-pink", lilac: "text-lilac", amber: "text-amber" } as const;

export function Page({
  title,
  action,
  tone = "brand",
  children,
}: {
  title: string;
  action?: React.ReactNode;
  /** The headline's color. Each tab has its own. */
  tone?: keyof typeof TONES;
  children: React.ReactNode;
}) {
  // Short tab names go big and loud; a long recipe name stays readable.
  const short = title.length <= 12;
  return (
    <>
      <main className="mx-auto max-w-xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-32">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-[0.25em] text-stone-500">SHELF LIFE</p>
            <h1
              className={`font-display font-extrabold leading-none ${TONES[tone]} ${
                short ? "text-4xl uppercase" : "text-2xl leading-tight"
              }`}
            >
              {title}
            </h1>
          </div>
          {action}
        </header>
        {children}
      </main>
      <TabBar />
    </>
  );
}
