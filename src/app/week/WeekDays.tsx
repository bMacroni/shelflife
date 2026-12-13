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
      {error && <p className="mb-2 rounded-2xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <ul className="space-y-1.5">
        {days.map((d, i) => {
          const dragging = drag?.from === i;
          const target = drag && drag.over === i && drag.from !== i;
          const tone = DAY_TONES[i % 7];
          return (
            <li
              key={d.date}
              ref={rowRef(i)}
              className={`relative ${dragging ? "z-10" : ""}`}
              style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
            >
              <div
                className={`flex items-stretch overflow-hidden rounded-[1.75rem] ${d.isToday ? "min-h-28" : "min-h-[4.5rem]"} ${
                  d.meal ? tone : "border-2 border-dashed border-stone-300 text-ink"
                } ${dragging ? "shadow-[0_12px_30px_rgba(0,0,0,0.7)]" : ""} ${target ? "ring-4 ring-ink" : ""}`}
              >
                <p
                  className={`flex w-10 shrink-0 rotate-180 items-center justify-center border-l-2 font-display text-[15px] font-extrabold tracking-[0.15em] [writing-mode:vertical-rl] ${
                    d.meal ? "border-black/15" : "border-stone-200"
                  }`}
                >
                  {d.day.toUpperCase()}
                </p>
                <Link href={`/week/${d.date}`} className="flex min-w-0 flex-1 flex-col justify-center py-2.5 pl-3.5 pr-1">
                  <span className="flex items-center gap-1.5 text-xs font-bold tracking-wider opacity-80">
                    {d.isToday && <Icon name="flame" size={15} />}
                    {d.isToday ? "TONIGHT · " : ""}
                    {d.shortDate.toUpperCase()}
                    {d.meal?.servings && ` · MAKES ${d.meal.servings}`}
                  </span>
                  {d.meal ? (
                    <span className={`mt-0.5 font-display font-extrabold leading-tight ${d.isToday ? "text-2xl" : "text-[17px]"}`}>
                      {d.meal.title}
                    </span>
                  ) : (
                    <span className="mt-0.5 flex items-center gap-1.5 font-bold">
                      <Icon name="plus" size={18} />
                      Plan dinner
                    </span>
                  )}
                </Link>
                {d.meal?.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.meal.image} alt="" className="my-2 h-14 w-14 shrink-0 self-center rounded-2xl object-cover" />
                )}
                {d.meal && (
                  <button
                    type="button"
                    {...handleProps(i)}
                    className="flex w-12 shrink-0 cursor-grab items-center justify-center opacity-70"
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
      <p className="mt-3 text-center text-xs text-stone-400">Drag the handle to move a meal. Dropping on a planned day swaps them.</p>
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
