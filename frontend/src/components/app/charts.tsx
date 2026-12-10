import { Box, Stack, Tooltip, Typography, useTheme } from "@mui/material";

/** Small themed bar charts. They read colours from the central theme only. */
export function DayBars({
  data,
  height = 150,
}: {
  data: { label: string; calls: number }[];
  height?: number;
}) {
  const theme = useTheme();
  const max = Math.max(1, ...data.map((d) => d.calls));
  return (
    <Box>
      <Stack direction="row" alignItems="flex-end" spacing={0.75} sx={{ height }}>
        {data.map((d, i) => (
          <Tooltip
            key={d.label}
            title={`${d.label}: ${d.calls} call${d.calls === 1 ? "" : "s"}`}
            arrow
          >
            <Box
              sx={{
                flex: 1,
                height: `${Math.max(4, (d.calls / max) * 100)}%`,
                borderRadius: 1,
                bgcolor: i === data.length - 1 ? "primary.main" : theme.palette.action.selected,
                transition: "height .4s",
                "&:hover": { bgcolor: "primary.main" },
              }}
            />
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
        <Typography variant="caption">{data[0]?.label}</Typography>
        <Typography variant="caption">{data[data.length - 1]?.label}</Typography>
      </Stack>
    </Box>
  );
}

export function HBars({
  items,
  tone = "primary",
}: {
  items: { label: string; value: number; note?: string }[];
  tone?: "primary" | "violet" | "orange";
}) {
  const theme = useTheme();
  const max = Math.max(1, ...items.map((i) => i.value));
  const color = tone === "primary" ? theme.palette.primary.main : theme.palette[tone];
  return (
    <Stack spacing={1.5}>
      {items.map((i) => (
        <Box key={i.label}>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {i.label}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {i.note ?? i.value}
            </Typography>
          </Stack>
          <Box sx={{ height: 8, borderRadius: 99, bgcolor: theme.palette.action.selected }}>
            <Box
              sx={{
                width: `${(i.value / max) * 100}%`,
                height: "100%",
                borderRadius: 99,
                bgcolor: color,
                transition: "width .5s",
              }}
            />
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
