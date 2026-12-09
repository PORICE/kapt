export function WorkspaceSkeleton() {
  return (
    <div className="workspace-loading min-h-screen bg-[var(--bg-page)] p-4 sm:p-6 flex gap-6" role="status" aria-label="Loading workspace" aria-busy="true">
      <span className="sr-only">Loading your workspace</span>
      <aside aria-hidden="true" className="hidden md:block w-[76px] shrink-0 rounded-[30px] bg-[#191A1E] p-5 space-y-7">
        <div className="skeleton h-9 w-9 rounded-lg" />
        {Array.from({ length: 7 }, (_, i) => <div key={i} className="skeleton h-8 rounded-lg" />)}
      </aside>
      <div aria-hidden="true" className="flex-1 space-y-6">
        <div className="bg-[var(--bg-surface)] rounded-2xl p-6 flex justify-between"><div className="skeleton h-7 w-36 rounded" /><div className="skeleton h-9 w-28 rounded-lg" /></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{Array.from({length:4},(_,i)=><div key={i} className="rounded-2xl bg-[var(--bg-surface)] p-6 space-y-4"><div className="skeleton h-3 w-20 rounded" /><div className="skeleton h-9 w-24 rounded" /></div>)}</div>
        <div className="rounded-2xl bg-[var(--bg-surface)] p-6 space-y-8"><div className="skeleton h-5 w-44 rounded" /><div className="skeleton h-64 rounded-xl" /></div>
      </div>
    </div>
  );
}
