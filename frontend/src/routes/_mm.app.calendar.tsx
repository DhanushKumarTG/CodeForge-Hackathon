import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Chip,
  Divider,
  IconButton,
  Popover,
  ToggleButton,
  ToggleButtonGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { alpha } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { ErrorState, PageHeader, useToast } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/calendar")({
  head: () => ({ meta: [{ title: "My calendar · MetaMate" }] }),
  component: CalendarPage,
});

type Kind = "meeting" | "focus" | "block" | "demo_call";
interface CalEvent {
  id: string;
  title: string;
  notes: string;
  kind: Kind;
  source: "manual" | "handoff";
  startsAt: string;
  endsAt: string;
}
interface Availability {
  timeZone: string;
  free: { start: string; end: string }[];
  freeNow: boolean | null;
}

const KINDS: { v: Exclude<Kind, "demo_call">; label: string }[] = [
  { v: "meeting", label: "Meeting" },
  { v: "focus", label: "Focus time" },
  { v: "block", label: "Not available" },
];
const KIND_LABEL: Record<Kind, string> = {
  meeting: "Meeting",
  focus: "Focus time",
  block: "Not available",
  demo_call: "Demo call",
};
const KIND_COLOR: Record<Kind, "primary" | "info" | "warning" | "secondary"> = {
  meeting: "primary",
  focus: "info",
  block: "warning",
  demo_call: "secondary",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (d: Date) => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hm = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The six-week (or five) grid for a month, starting on Monday. */
function gridDays(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  return days[35]!.getMonth() === month.getMonth() ? days : days.slice(0, 35);
}

interface Draft {
  title: string;
  kind: Exclude<Kind, "demo_call">;
  date: string;
  start: string;
  end: string;
}
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** A 30-minute slot on `day`: the next half hour for today, 10:00 for other days. */
const draftAt = (day: Date): Draft => {
  const s = new Date(day);
  const now = new Date();
  if (dayKey(day) === dayKey(now))
    s.setHours(now.getHours(), Math.ceil((now.getMinutes() + 1) / 30) * 30, 0, 0);
  else s.setHours(10, 0, 0, 0);
  return {
    title: "",
    kind: "meeting",
    date: dayKey(s),
    start: clock(s),
    end: clock(new Date(s.getTime() + 30 * 60_000)),
  };
};

function CalendarPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const days = useMemo(() => gridDays(month), [month]);
  const range = useMemo(() => {
    const from = new Date(days[0]!);
    const to = new Date(days[days.length - 1]!);
    to.setDate(to.getDate() + 1);
    return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
  }, [days]);

  const events = useQuery({
    queryKey: ["cal-events", range],
    queryFn: () => api.get<CalEvent[]>(`/calendar/events?${range}`),
  });
  const avail = useQuery({
    queryKey: ["cal-me"],
    queryFn: () => api.get<Availability>("/calendar/me"),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["cal-events"] });
    void qc.invalidateQueries({ queryKey: ["cal-me"] });
  };

  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events.data ?? []) {
      // An event that crosses midnight shows on every day it touches.
      const end = new Date(e.endsAt);
      for (
        let d = new Date(e.startsAt);
        d < end;
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
      ) {
        const k = dayKey(d);
        m.set(k, [...(m.get(k) ?? []), e]);
      }
    }
    return m;
  }, [events.data]);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [picked, setPicked] = useState<CalEvent | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [day, setDay] = useState<Date | null>(null);
  const add = useMutation({
    mutationFn: (d: Draft) =>
      api.post("/calendar/events", {
        title: d.title,
        kind: d.kind,
        startsAt: new Date(`${d.date}T${d.start}`).toISOString(),
        endsAt: new Date(`${d.date}T${d.end}`).toISOString(),
      }),
    onSuccess: () => {
      toast("Added to your calendar");
      setDraft(null);
      setAnchor(null);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/calendar/events/${id}`),
    onSuccess: () => {
      toast("Removed");
      setPicked(null);
      refresh();
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const today = dayKey(new Date());
  const nextFree = avail.data?.free[0];
  const open = (d: Date, el: HTMLElement) => {
    add.reset();
    setDraft(draftAt(d));
    setAnchor(el);
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="My calendar"
        subtitle="MetaMate checks this before it brings you into a call."
        actions={
          <Button
            variant="contained"
            startIcon={<AddRoundedIcon />}
            onClick={(e) => open(day ?? new Date(), e.currentTarget)}
          >
            Add event
          </Button>
        }
      />
      {avail.data && (
        <Alert severity={avail.data.freeNow ? "success" : "info"} variant="outlined">
          {avail.data.freeNow
            ? "You are free right now, so MetaMate can invite you to a live call."
            : nextFree
              ? `You are not available right now. Next free: ${when(nextFree.start)}.`
              : "You are not available right now."}
        </Alert>
      )}
      {events.error && <ErrorState error={events.error} onRetry={() => void events.refetch()} />}

      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton
          aria-label="Previous month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          <ChevronLeftRoundedIcon />
        </IconButton>
        <Typography variant="h6" sx={{ minWidth: 190, textAlign: "center" }}>
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </Typography>
        <IconButton
          aria-label="Next month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          <ChevronRightRoundedIcon />
        </IconButton>
        <Button
          size="small"
          onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
        >
          Today
        </Button>
      </Stack>

      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems={{ lg: "flex-start" }}>
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            overflow: "hidden",
            bgcolor: "background.paper",
          }}
        >
          {WEEKDAYS.map((w) => (
            <Typography
              key={w}
              variant="caption"
              color="text.secondary"
              sx={{
                p: 1,
                textAlign: "center",
                fontWeight: 600,
                borderBottom: 1,
                borderColor: "divider",
              }}
            >
              {w}
            </Typography>
          ))}
          {days.map((d, i) => {
            const k = dayKey(d);
            const list = byDay.get(k) ?? [];
            const inMonth = d.getMonth() === month.getMonth();
            const isToday = k === today;
            const selected = !!day && dayKey(day) === k;
            return (
              <Box
                key={k}
                role="button"
                tabIndex={0}
                aria-label={`${d.toDateString()}, ${list.length} events. Open day`}
                onClick={() => setDay(d)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDay(d)}
                sx={(t) => ({
                  minHeight: { xs: 76, md: 112 },
                  aspectRatio: { md: "1 / 0.8" },
                  p: 0.75,
                  cursor: "pointer",
                  overflow: "hidden",
                  borderRight: i % 7 === 6 ? 0 : 1,
                  borderBottom: 1,
                  borderColor: "divider",
                  opacity: inMonth ? 1 : 0.45,
                  bgcolor: selected
                    ? alpha(t.palette.primary.main, 0.16)
                    : isToday
                      ? alpha(t.palette.primary.main, 0.08)
                      : "transparent",
                  outline: selected ? `2px solid ${t.palette.primary.main}` : "none",
                  outlineOffset: -2,
                  "&:hover": { bgcolor: alpha(t.palette.primary.main, 0.12) },
                  "&:focus-visible": {
                    outline: `2px solid ${t.palette.primary.main}`,
                    outlineOffset: -2,
                  },
                })}
              >
                <Typography
                  variant="caption"
                  sx={{
                    display: "inline-flex",
                    width: 24,
                    height: 24,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "50%",
                    fontWeight: isToday ? 700 : 500,
                    bgcolor: isToday ? "primary.main" : "transparent",
                    color: isToday ? "primary.contrastText" : "text.primary",
                  }}
                >
                  {d.getDate()}
                </Typography>
                <Stack spacing={0.4} sx={{ mt: 0.5 }}>
                  {list.slice(0, 3).map((e) => (
                    <Box
                      key={e.id}
                      onClick={() => setDay(d)}
                      sx={(t) => ({
                        px: 0.75,
                        py: 0.1,
                        borderRadius: 0.75,
                        fontSize: 11.5,
                        lineHeight: 1.5,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        bgcolor: alpha(t.palette[KIND_COLOR[e.kind]].main, 0.18),
                        borderLeft: `3px solid ${t.palette[KIND_COLOR[e.kind]].main}`,
                      })}
                    >
                      {hm(e.startsAt)} {e.title}
                    </Box>
                  ))}
                  {list.length > 3 && (
                    <Typography variant="caption" color="text.secondary" sx={{ pl: 0.5 }}>
                      +{list.length - 3} more
                    </Typography>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Box>

        <Popover
          open={!!anchor && !!draft}
          anchorEl={anchor}
          onClose={() => {
            setAnchor(null);
            setDraft(null);
          }}
          anchorOrigin={{ vertical: "center", horizontal: "center" }}
          transformOrigin={{ vertical: "top", horizontal: "center" }}
          slotProps={{ paper: { sx: { width: 340, p: 2 } } }}
        >
          {draft && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                add.mutate(draft);
              }}
            >
              <Stack spacing={1.5}>
                <TextField
                  autoFocus
                  variant="standard"
                  placeholder="Add title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  slotProps={{ htmlInput: { "aria-label": "Title", maxLength: 200 } }}
                  required
                />
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={draft.kind}
                  onChange={(_, v: Draft["kind"] | null) => v && setDraft({ ...draft, kind: v })}
                  aria-label="Type"
                >
                  {KINDS.map((k) => (
                    <ToggleButton key={k.v} value={k.v} sx={{ textTransform: "none", px: 1.25 }}>
                      {k.label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                <TextField
                  type="date"
                  size="small"
                  label="Date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  slotProps={{ inputLabel: { shrink: true } }}
                  required
                />
                <Stack direction="row" spacing={1} alignItems="center">
                  <TextField
                    type="time"
                    size="small"
                    label="From"
                    value={draft.start}
                    onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                    slotProps={{ inputLabel: { shrink: true } }}
                    required
                  />
                  <Typography color="text.secondary">–</Typography>
                  <TextField
                    type="time"
                    size="small"
                    label="To"
                    value={draft.end}
                    onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                    slotProps={{ inputLabel: { shrink: true } }}
                    required
                  />
                </Stack>
                {add.error && <Alert severity="error">{errorMessage(add.error)}</Alert>}
                <Stack direction="row" justifyContent="flex-end" spacing={1}>
                  <Button
                    onClick={() => {
                      setAnchor(null);
                      setDraft(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={add.isPending || !draft.title.trim()}
                  >
                    {add.isPending ? "Saving…" : "Save"}
                  </Button>
                </Stack>
              </Stack>
            </form>
          )}
        </Popover>

        {day && (
          <Box
            component="aside"
            aria-label="Day schedule"
            sx={{
              width: { xs: "100%", lg: 340 },
              flexShrink: 0,
              p: 2.5,
              border: 1,
              borderColor: "divider",
              borderRadius: 2,
              bgcolor: "background.paper",
              alignSelf: "flex-start",
              position: { lg: "sticky" },
              top: { lg: 16 },
            }}
          >
            <Stack spacing={2}>
              <Stack direction="row" alignItems="flex-start" justifyContent="space-between">
                <Box>
                  <Typography variant="h6">
                    {day.toLocaleDateString(undefined, { weekday: "long" })}
                  </Typography>
                  <Typography color="text.secondary">
                    {day.toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </Typography>
                </Box>
                <IconButton aria-label="Close" onClick={() => setDay(null)}>
                  <CloseRoundedIcon />
                </IconButton>
              </Stack>
              <Divider />
              {(() => {
                const list = [...(byDay.get(dayKey(day)) ?? [])].sort((a, b) =>
                  a.startsAt.localeCompare(b.startsAt),
                );
                if (!list.length)
                  return (
                    <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
                      No events
                    </Typography>
                  );
                return (
                  <Stack spacing={1.5}>
                    <Typography variant="body2" color="text.secondary">
                      {list.length} {list.length === 1 ? "event" : "events"}
                    </Typography>
                    {list.map((e) => (
                      <Box
                        key={e.id}
                        sx={(t) => ({
                          p: 1.5,
                          borderRadius: 1.5,
                          border: 1,
                          borderColor: "divider",
                          borderLeft: `4px solid ${t.palette[KIND_COLOR[e.kind]].main}`,
                        })}
                      >
                        <Stack direction="row" alignItems="flex-start" spacing={1}>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" color="text.secondary">
                              {hm(e.startsAt)} – {hm(e.endsAt)}
                            </Typography>
                            <Typography fontWeight={600} sx={{ wordBreak: "break-word" }}>
                              {e.title}
                            </Typography>
                            {e.notes && (
                              <Typography variant="body2" sx={{ mt: 0.5, wordBreak: "break-word" }}>
                                {e.notes}
                              </Typography>
                            )}
                            <Chip
                              size="small"
                              label={KIND_LABEL[e.kind]}
                              color={KIND_COLOR[e.kind]}
                              variant="outlined"
                              sx={{ mt: 1 }}
                            />
                            {e.source === "handoff" && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: "block", mt: 0.5 }}
                              >
                                Booked by MetaMate
                              </Typography>
                            )}
                          </Box>
                          {e.source === "manual" && (
                            <IconButton
                              aria-label={`Remove ${e.title}`}
                              onClick={() => remove.mutate(e.id)}
                              disabled={remove.isPending}
                            >
                              <DeleteOutlineIcon />
                            </IconButton>
                          )}
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                );
              })()}
            </Stack>
          </Box>
        )}
      </Stack>

      <Dialog open={!!picked} onClose={() => setPicked(null)} fullWidth maxWidth="xs">
        {picked && (
          <>
            <DialogTitle>{picked.title}</DialogTitle>
            <DialogContent>
              <Typography variant="body2" color="text.secondary">
                {KIND_LABEL[picked.kind]} · {when(picked.startsAt)} – {hm(picked.endsAt)}
              </Typography>
              {picked.notes && <Typography sx={{ mt: 1.5 }}>{picked.notes}</Typography>}
              {picked.source === "handoff" && (
                <Typography variant="body2" sx={{ mt: 1.5 }}>
                  MetaMate put this call here, so it can't be edited.
                </Typography>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setPicked(null)}>Close</Button>
              {picked.source === "manual" && (
                <Button
                  color="error"
                  startIcon={<DeleteOutlineIcon />}
                  onClick={() => remove.mutate(picked.id)}
                  disabled={remove.isPending}
                >
                  Remove
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
