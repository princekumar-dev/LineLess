export default function LineLessLoader({ label = 'Loading' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className="ll-loader-dots" aria-hidden="true">
        <span className="ll-loader-dot" />
        <span className="ll-loader-dot" />
        <span className="ll-loader-dot" />
      </div>
      <span className="text-xs font-bold uppercase tracking-widest text-[#387E89]/80">{label}</span>
    </div>
  );
}
