import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { acceptInvite } from "../../auth-actions";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  const { error } = await searchParams;
  const [user, household] = await Promise.all([
    currentUser(),
    queryOne<{ name: string }>("select name from household where invite_code = $1", [code]),
  ]);

  if (!household) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
        <h1 className="text-2xl font-bold">This invite link isn&apos;t valid</h1>
        <p className="mt-2 text-stone-600">Ask for a new link from the Household screen.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">Join {household.name} on Shelf Life</h1>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
      <form action={acceptInvite} className="mt-6 space-y-3">
        <input type="hidden" name="code" value={code} />
        <label className="block text-sm font-medium">
          Your name
          <input name="name" className="input mt-1" required />
        </label>
        {!user && (
          <>
            <label className="block text-sm font-medium">
              Email
              <input name="email" type="email" autoComplete="email" className="input mt-1" required />
            </label>
            <label className="block text-sm font-medium">
              Choose a password (at least 8 characters)
              <input name="password" type="password" minLength={8} autoComplete="new-password" className="input mt-1" required />
            </label>
          </>
        )}
        <button className="btn-primary w-full">Join</button>
      </form>
      {!user && (
        <p className="mt-6 text-sm text-stone-500">
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(`/invite/${code}`)}`} className="text-brand underline">
            Sign in first
          </Link>
        </p>
      )}
    </main>
  );
}
