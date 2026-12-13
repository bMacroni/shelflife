import { redirect } from "next/navigation";
import { dayOfWeek, todayIn } from "@/lib/week";

export const dynamic = "force-dynamic";

// Opens on Week, or on List on Saturday and Sunday mornings (shopping time).
export default function Home() {
  const today = todayIn();
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
  const day = dayOfWeek(today);
  redirect((day === 6 || day === 0) && hour < 12 ? "/list" : "/week");
}
