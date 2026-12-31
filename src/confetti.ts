import { prefersLessMotion } from "./motion.ts";

const PIECES = 48;
const COLORS = ["var(--orange-500)", "var(--orange-200)", "var(--navy-800)", "var(--industrial)"];

/** A short burst of confetti from the middle of something on the page; nothing with reduce motion on. */
export function burstConfetti(from: Element): void {
  if (prefersLessMotion()) {
    return;
  }
  const { left, top, width, height } = from.getBoundingClientRect();
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  box.style.left = `${left + width / 2}px`;
  // Kept on screen when what it's for is scrolled away.
  box.style.top = `${Math.min(Math.max(top + height / 2, 80), window.innerHeight - 80)}px`;
  document.body.append(box);
  const falls = Array.from({ length: PIECES }, (_, index) => {
    const piece = document.createElement("span");
    piece.style.background = COLORS[index % COLORS.length];
    box.append(piece);
    const angle = Math.random() * 2 * Math.PI;
    const reach = 60 + Math.random() * 130;
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach - 70;
    const spin = Math.random() * 720 - 360;
    return piece.animate(
      [
        { transform: "translate(0, 0) scale(0.4)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px) rotate(${spin}deg)`, opacity: 1, offset: 0.4, easing: "ease-in" },
        { transform: `translate(${x * 1.2}px, ${y + 200}px) rotate(${spin * 2}deg)`, opacity: 0 },
      ],
      { duration: 1100 + Math.random() * 500, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)", fill: "forwards" },
    ).finished;
  });
  void Promise.allSettled(falls).then(() => box.remove());
}
