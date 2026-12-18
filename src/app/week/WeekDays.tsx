"use client";

import Link from "next/link";
import { Icon } from "@/components/Icon";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useDrag } from "@/components/useDrag";
import { moveToGroup } from "@/lib/drag";
import { moveMealTo } from "./actions";

export type DayMealRow = { id: string; title: string; image: string | null; servings?: number | null };

export type DayRow = {
  date: string;
  day: string; // "Sun"
  shortDate: string; // "Dec 13"
  isToday: boolean;
  meals: DayMealRow[]; // in the order they're listed on the day
};

/**
 * The week's seven days. A day can hold several recipes or items. Drag one by its handle onto another day to
 * move it; it joins whatever is already planned there. "Add" on a planned day adds another.
 */
export function WeekDays({ days: initial }: { days: DayRow[] }) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  // Take the server's version whenever it changes (other phone, or after a move).
  useEffect(() => setDays(initial), [initial]);

  const { drag, handleProps, rowRef } = useDrag((from, to, mealId) => {
    if (!mealId) return;
    const target = days[to];
    setError(null);
    setDays((ds) => moveToGroup(ds, from, to, mealId));
    start(async () => {
      try {
        await moveMealTo(mealId, target.date);
      } catch {
        setError("That move didn't save. Check your connection and try again.");
      }
      router.refresh();
    });
  });

  return (
    <>
      {error && <p className="mb-2 rounded-2xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <ul className="space-y-1.5">
        {days.map((d, i) => {
          const planned = d.meals.length > 0;
          const target = drag && drag.over === i && drag.from !== i;
          const tone = DAY_TONES[i % 7];
          return (
            <li key={d.date} ref={rowRef(i)} className={`relative ${drag?.from === i ? "z-10" : ""}`}>
              <div
                className={`flex items-stretch rounded-[1.75rem] ${d.isToday ? "min-h-28" : "min-h-[4.5rem]"} ${
                  planned ? tone : "border-2 border-dashed border-stone-300 text-ink"
                } ${target ? "ring-4 ring-ink" : ""}`}
              >
                <p
                  className={`flex w-10 shrink-0 rotate-180 items-center justify-center border-l-2 font-display text-[15px] font-extrabold tracking-[0.15em] [writing-mode:vertical-rl] ${
                    planned ? "border-black/15" : "border-stone-200"
                  }`}
                >
                  {d.day.toUpperCase()}
                </p>
                <div className="flex min-w-0 flex-1 flex-col justify-center py-2.5 pl-3.5">
                  <Link
                    href={`/week/${d.date}`}
                    className="flex items-center gap-1.5 pr-3 text-xs font-bold tracking-wider opacity-80"
                  >
                    {d.isToday && <Icon name="flame" size={15} />}
                    {d.isToday ? "TONIGHT · " : ""}
                    {d.shortDate.toUpperCase()}
                  </Link>
                  {planned ? (
                    <>
                      <ul className="mt-0.5">
                        {d.meals.map((m) => {
                          const dragging = drag?.from === i && drag.key === m.id;
                          return (
                            <li
                              key={m.id}
                              className={`relative flex items-center ${
                                dragging ? `z-10 rounded-2xl pl-2 ${tone} shadow-[0_12px_30px_rgba(0,0,0,0.7)]` : ""
                              }`}
                              style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
                            >
                              <Link href={`/week/${d.date}`} className="min-w-0 flex-1 py-1">
                                <span
                                  className={`block font-display font-extrabold leading-tight ${
                                    d.isToday ? "text-xl" : "text-[17px]"
                                  }`}
                                >
                                  {m.title}
                                </span>
                                {m.servings && (
                                  <span className="block text-xs font-bold tracking-wider opacity-80">MAKES {m.servings}</span>
                                )}
                              </Link>
                              {m.image && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={m.image} alt="" className="ml-2 h-11 w-11 shrink-0 rounded-xl object-cover" />
                              )}
                              <button
                                type="button"
                                {...handleProps(i, m.id)}
                                className="flex h-11 w-12 shrink-0 cursor-grab items-center justify-center opacity-70"
                                aria-label={`Drag ${m.title} to another day`}
                              >
                                <Icon name="grip" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      <Link
                        href={`/week/${d.date}`}
                        className="mt-1 inline-flex h-10 items-center gap-1 self-start rounded-full bg-black/15 px-3.5 text-sm font-bold"
                        aria-label={`Add another recipe or item to ${d.day} ${d.shortDate}`}
                      >
                        <Icon name="plus" size={16} />
                        Add
                      </Link>
                    </>
                  ) : (
                    <Link href={`/week/${d.date}`} className="mt-0.5 flex items-center gap-1.5 pr-3 font-bold">
                      <Icon name="plus" size={18} />
                      Plan dinner
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-center text-xs text-stone-400">
        Drag a handle to move that one to another day. It joins whatever is already planned there.
      </p>
    </>
  );
}

/** Each weekday keeps its own color, Sunday first. Cobalt Tuesday takes white text; the rest take black. */
const DAY_TONES = [
  "bg-day-sun text-night",
  "bg-day-mon text-night",
  "bg-day-tue text-white",
  "bg-day-wed text-night",
  "bg-day-thu text-night",
  "bg-day-fri text-night",
  "bg-day-sat text-night",
];
