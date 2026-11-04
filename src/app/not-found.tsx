import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <div className="card card-pad text-center py-16 max-w-xl mx-auto space-y-3">
        <div className="eyebrow">Page not found</div>
        <h1 className="page-title">We couldn&apos;t find that page</h1>
        <p className="text-[15px] text-[var(--ink-soft)]">It may have moved, or the link may be out of date.</p>
        <div className="flex flex-wrap justify-center gap-2 pt-3">
          <Link href="/" className="btn btn-primary">Go home</Link>
          <Link href="/schemes" className="btn btn-secondary">Browse schemes</Link>
        </div>
      </div>
    </div>
  );
}
