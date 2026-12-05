export function ScrollProgressBar() {
  return (
    <div
      aria-hidden="true"
      className="haforis-scroll-progress pointer-events-none fixed top-0 left-0 right-0 z-[310] h-[2px] origin-left bg-gradient-to-r from-accent-brand via-[var(--wave-cyan)] to-accent-brand opacity-85"
    />
  );
}
