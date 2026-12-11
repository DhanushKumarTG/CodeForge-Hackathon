import { Box, Divider, Stack, Typography, useTheme } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import type { HandoffDetail } from "@/lib/types";

/** Private coaching for the teammate on a call. The prospect never sees this. */
export function WhisperPanel({ items }: { items: HandoffDetail["whisper"] }) {
  const theme = useTheme();
  return (
    <>
      <Stack direction="row" spacing={1} alignItems="center">
        <LockOutlinedIcon fontSize="small" sx={{ color: "violet" }} />
        <Typography variant="h4">Whisper</Typography>
      </Stack>
      <Typography variant="caption">Only you see this. MetaMate suggests, you decide.</Typography>
      <Divider sx={{ my: 1.5 }} />
      <Stack spacing={1.5}>
        {items.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No suggestions yet.
          </Typography>
        )}
        {items.map((w, i) => (
          <Box
            key={i}
            sx={{
              pl: 1.5,
              borderLeft: `3px solid ${w.tone === "gap" ? theme.palette.violet : w.tone === "watch" ? theme.palette.warning.main : theme.palette.primary.main}`,
            }}
          >
            <Typography variant="overline" color="text.secondary">
              {w.tone === "gap" ? "Product gap" : w.tone === "watch" ? "Watch for" : "Tip"}
            </Typography>
            <Typography variant="body2">{w.text}</Typography>
          </Box>
        ))}
      </Stack>
    </>
  );
}
