"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useDrag } from "@/components/useDrag";
import { moveMealTo } from "./actions";

export type DayRow = {
  date: string;
  day: string; // "Sun"
  shortDate: string; // "Dec 13"
  isToday: boolean;
  meal: { title: string; image: string | null; servings?: number | null } | null;
};

/** The week's seven days. Drag a meal by its handle onto another day to move it; a planned day swaps. */
export function WeekDays({ days: initial }: { days: DayRow[] }) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  // Take the server's version whenever it changes (other phone, or after a move).
  useEffect(() => setDays(initial), [initial]);

  const { drag, handleProps, rowRef } = useDrag((from, to) => {
    const a = days[from];
    const b = days[to];
    setError(null);
    setDays((ds) => ds.map((d, i) => (i === from ? { ...d, meal: b.meal } : i === to ? { ...d, meal: a.meal } : d)));
    start(async () => {
      try {
        await moveMealTo(a.date, b.date);
      } catch {
        setError("That move didn't save. Check your connection and try again.");
      }
      router.refresh();
    });
  });

  return (
    <>
      {error && <p className="mb-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <ul className="space-y-2">
        {days.map((d, i) => {
          const dragging = drag?.from === i;
          const target = drag && drag.over === i && drag.from !== i;
          return (
            <li
              key={d.date}
              ref={rowRef(i)}
              className={`relative ${dragging ? "z-10" : ""}`}
              style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
            >
              <div
                className={`card flex min-h-16 items-center ${d.isToday ? "border-brand ring-2 ring-brand/30" : ""} ${
                  dragging ? "shadow-lg" : ""
                } ${target ? "border-brand bg-brand-light" : ""}`}
              >
                <Link href={`/week/${d.date}`} className="flex flex-1 items-center gap-3 p-3">
                  <div className="w-14 shrink-0 text-center">
                    <p className={`text-sm font-semibold ${d.isToday ? "text-brand" : ""}`}>{d.day}</p>
                    <p className="text-xs text-stone-500">{d.shortDate}</p>
                  </div>
                  {d.meal?.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.meal.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                  )}
                  <p className={`flex-1 ${d.meal ? "font-medium" : "text-stone-400"}`}>{d.meal?.title ?? "Tap to plan dinner"}
                    {d.meal?.servings && <span className="ml-1 text-sm font-normal text-stone-500">· for {d.meal.servings}</span>}
                  </p>
                </Link>
                {d.meal && (
                  <button
                    type="button"
                    {...handleProps(i)}
                    className="flex min-h-16 w-12 shrink-0 cursor-grab items-center justify-center text-xl text-stone-400"
                    aria-label={`Drag ${d.meal.title} to another day`}
                  >
                    <Icon name="grip" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-center text-xs text-stone-400">Drag the handle to move a meal. Dropping on a planned day swaps them.</p>
    </>
  );
}
