export default function SkeletonCard() {
  return (
      <div className="flex flex-col rounded-3xl border border-white/60 bg-white/40 backdrop-blur-md overflow-hidden animate-pulse h-full shadow-glass">
        <div className="h-1.5 w-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)]" />
        <div className="h-40 bg-white/20" />
        <div className="p-5 space-y-3">
          <div className="h-4 w-3/4 bg-white/40 rounded-lg" />
          <div className="h-3 w-1/2 bg-white/30 rounded-lg" />
          <div className="space-y-2 pt-2">
            <div className="h-1.5 w-full bg-white/30 rounded-full" />
            <div className="h-1.5 w-full bg-white/30 rounded-full" />
          </div>
          <div className="h-10 w-full bg-white/40 rounded-xl mt-3" />
        </div>
      </div>
      );
}
