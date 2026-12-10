import { Pause, Play, RotateCcw } from "lucide-react";

/** Pause, play or replay a timed showcase. */
export function PlayToggle({
  done,
  playing,
  onClick,
  label,
}: {
  done: boolean;
  playing: boolean;
  onClick: () => void;
  label: string;
}) {
  const text = done ? "Replay" : playing ? "Pause" : "Play";
  const Icon = done ? RotateCcw : playing ? Pause : Play;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${text} ${label}`}
      className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Icon aria-hidden className="size-3" />
      {text}
    </button>
  );
}
