import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Chip,
  IconButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import { alpha } from "@mui/material/styles";
import {
  jurySalesCalendar,
  type JuryCalEvent,
  type JuryCalKind,
  type JurySalesCalendarMode,
} from "@/lib/jury-calendar-mock";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const KIND_LABEL: Record<JuryCalKind, string> = {
  meeting: "Meeting",
  focus: "Focus time",
  block: "Not available",
  demo_call: "Demo call",
};
const KIND_COLOR: Record<JuryCalKind, "primary" | "info" | "warning" | "secondary"> = {
  meeting: "primary",
  focus: "info",
  block: "warning",
  demo_call: "secondary",
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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

/** Read-only My calendar UI (same layout as /app/calendar) with jury mock data. */
export function JuryCalendarShowcase({
  mode,
  onModeChange,
  compact,
}: {
  mode: JurySalesCalendarMode;
  onModeChange?: (m: JurySalesCalendarMode) => void;
  compact?: boolean;
}) {
  const { availability, events } = jurySalesCalendar(mode);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const days = useMemo(() => gridDays(month), [month]);
  const today = dayKey(new Date());

  const byDay = useMemo(() => {
    const m = new Map<string, JuryCalEvent[]>();
    for (const e of events) {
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
  }, [events]);

  const nextFree = availability.free[0];

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        alignItems={{ sm: "center" }}
        justifyContent="space-between"
        spacing={1}
      >
        <Typography variant="subtitle1" fontWeight={600}>
          Priya Sharma · Sales calendar
        </Typography>
        {onModeChange && (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={mode}
            onChange={(_, v: JurySalesCalendarMode | null) => v && onModeChange(v)}
            aria-label="Availability scenario"
          >
            <ToggleButton value="free_now" sx={{ textTransform: "none" }}>
              Free now
            </ToggleButton>
            <ToggleButton value="busy_book" sx={{ textTransform: "none" }}>
              Busy — book slot
            </ToggleButton>
          </ToggleButtonGroup>
        )}
      </Stack>

      <Alert
        severity={availability.freeNow ? "success" : "info"}
        variant="outlined"
        icon={<EventAvailableOutlinedIcon fontSize="inherit" />}
      >
        {availability.freeNow
          ? "Free right now — MetaMate can invite them to this live call."
          : nextFree
            ? `Not available now. Next free window: ${when(nextFree.start)}.`
            : "Not available in working hours."}
      </Alert>

      {!availability.freeNow && nextFree && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {availability.free.slice(0, 3).map((slot) => (
            <Chip
              key={slot.start}
              size="small"
              variant="outlined"
              color="primary"
              label={`Book ${when(slot.start)}`}
            />
          ))}
        </Stack>
      )}

      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton
          size="small"
          aria-label="Previous month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          <ChevronLeftRoundedIcon />
        </IconButton>
        <Typography variant="body2" sx={{ minWidth: 140, textAlign: "center", fontWeight: 600 }}>
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </Typography>
        <IconButton
          size="small"
          aria-label="Next month"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          <ChevronRightRoundedIcon />
        </IconButton>
      </Stack>

      <Box
        sx={{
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
              p: compact ? 0.5 : 1,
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
          return (
            <Box
              key={k}
              sx={(t) => ({
                minHeight: compact ? 56 : 72,
                p: 0.5,
                borderRight: i % 7 === 6 ? 0 : 1,
                borderBottom: 1,
                borderColor: "divider",
                opacity: inMonth ? 1 : 0.4,
                bgcolor: isToday ? alpha(t.palette.primary.main, 0.08) : "transparent",
              })}
            >
              <Typography
                variant="caption"
                sx={{
                  display: "inline-flex",
                  width: 22,
                  height: 22,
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
              <Stack spacing={0.25} sx={{ mt: 0.25 }}>
                {list.slice(0, compact ? 1 : 2).map((e) => (
                  <Box
                    key={e.id}
                    sx={(t) => ({
                      px: 0.5,
                      fontSize: 10,
                      lineHeight: 1.4,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      bgcolor: alpha(t.palette[KIND_COLOR[e.kind]].main, 0.18),
                      borderLeft: `2px solid ${t.palette[KIND_COLOR[e.kind]].main}`,
                    })}
                  >
                    {hm(e.startsAt)} {e.title}
                  </Box>
                ))}
              </Stack>
            </Box>
          );
        })}
      </Box>

      <Stack spacing={1}>
        <Typography variant="caption" color="text.secondary" textTransform="uppercase">
          Today&apos;s schedule (sample)
        </Typography>
        {events.map((e) => (
          <Box
            key={e.id}
            sx={(t) => ({
              p: 1.25,
              borderRadius: 1.5,
              border: 1,
              borderColor: "divider",
              borderLeft: `4px solid ${t.palette[KIND_COLOR[e.kind]].main}`,
            })}
          >
            <Typography variant="body2" color="text.secondary">
              {hm(e.startsAt)} – {hm(e.endsAt)}
            </Typography>
            <Typography variant="body2" fontWeight={600}>
              {e.title}
            </Typography>
            <Chip
              size="small"
              label={KIND_LABEL[e.kind]}
              color={KIND_COLOR[e.kind]}
              variant="outlined"
              sx={{ mt: 0.75 }}
            />
          </Box>
        ))}
      </Stack>
    </Stack>
  );
}