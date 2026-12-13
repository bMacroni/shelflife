import Link from "next/link";
import { signIn } from "../auth-actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="text-3xl font-bold text-brand">Shelf Life</h1>
      <p className="mt-2 text-stone-600">Dinners for the week, recipes from links, and one grocery list for Aldi and Trader Joe&apos;s.</p>
      {error && (
        <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-700">
          {error === "no-household" ? "This account isn't in a household yet. Open your invite link." : error}
        </p>
      )}
      <form action={signIn} className="mt-8 space-y-3">
        <input type="hidden" name="next" value={next ?? "/"} />
        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className="input mt-1" />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input name="password" type="password" required autoComplete="current-password" className="input mt-1" />
        </label>
        <button className="btn-primary w-full">Sign in</button>
      </form>
      <p className="mt-6 text-sm text-stone-500">
        First time here? <Link href="/setup" className="text-brand underline">Set up Shelf Life</Link>, or open the invite link
        you were sent.
      </p>
    </main>
  );
}
