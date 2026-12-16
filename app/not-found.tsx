import Link from "next/link";

export default function NotFound() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-semibold">Not found</h1>
      <p className="mt-2 text-zinc-600">That order does not exist in this store.</p>
      <Link href="/" className="mt-6 inline-block font-medium text-emerald-700 hover:underline">
        Back to checkout
      </Link>
    </div>
  );
}
