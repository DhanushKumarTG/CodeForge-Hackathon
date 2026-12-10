import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import SendIcon from "@mui/icons-material/Send";
import CallEndIcon from "@mui/icons-material/CallEnd";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import ThumbDownAltOutlinedIcon from "@mui/icons-material/ThumbDownAltOutlined";
import { api, POLL_MS } from "@/lib/api";
import { clock, dateTime, duration, SCREEN_LABEL } from "@/lib/format";
import type { DemoState } from "@/lib/types";
import { CallRoom } from "@/components/app/call/CallRoom";
import { ErrorState, Logo, Spinner, useToast } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/demo/$token")({
  head: () => ({ meta: [{ title: "Your demo · MetaMate" }] }),
  component: DemoRoom,
});

function DemoRoom() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["demo", token];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<DemoState>(`/demo/${token}`),
    refetchInterval: (s) => (s.state.data?.call.status === "ended" ? false : POLL_MS),
    retry: false,
  });
  const set = (s: DemoState) => qc.setQueryData(key, s);
  const [accepted, setAccepted] = useState(false);
  const [ending, setEnding] = useState(false);

  const start = useMutation({
    mutationFn: () => api.post<DemoState>(`/demo/${token}/start`, { aiNoticeAccepted: accepted }),
    onSuccess: set,
    onError: (e: Error) => toast(e.message, "error"),
  });
  const send = useMutation({
    mutationFn: (t: string) => api.post<DemoState>(`/demo/${token}/message`, { text: t }),
    onSuccess: set,
    onError: (e: Error) => toast(e.message, "error"),
  });
  const end = useMutation({
    mutationFn: (rating?: 1 | -1) =>
      api.post<DemoState>(`/demo/${token}/end`, rating ? { rating } : {}),
    onSuccess: (s) => {
      set(s);
      setEnding(false);
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const s = q.data;
  const frame = (children: React.ReactNode) => (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", color: "text.primary" }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: { xs: 2, md: 4 }, py: 1.5, borderBottom: 1, borderColor: "divider" }}
      >
        <Logo />
        {s && (
          <Typography variant="body2" color="text.secondary">
            {s.product.name} demo by {s.entity.name}
          </Typography>
        )}
      </Stack>
      <Box sx={{ maxWidth: 1240, mx: "auto", p: { xs: 2, md: 4 } }}>{children}</Box>
    </Box>
  );

  if (q.isLoading) return frame(<Spinner />);
  if (q.isError || !s)
    return frame(
      <Box sx={{ maxWidth: 520, mx: "auto", mt: 6 }}>
        <ErrorState error={q.error} />
        <Typography color="text.secondary" sx={{ mt: 2 }}>
          The link may have expired. You can ask for a new demo from the company’s page.
        </Typography>
      </Box>,
    );

  /* ----------------------------------------------------------- lobby (P2) */
  if (s.call.status === "lobby") {
    return frame(
      <Box sx={{ maxWidth: 560, mx: "auto", mt: { xs: 2, md: 8 } }}>
        <Card sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="h2" component="h1">
                You’re all set, {s.call.prospectName.split(" ")[0]}
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                MetaMate will show you {s.product.name} on screen and answer your questions. It
                takes about five minutes.
              </Typography>
            </Box>
            <Alert icon={<SmartToyOutlinedIcon />} severity="info">
              You will be talking with <b>MetaMate, an AI assistant</b>.{" "}
              {s.call.mode === "team"
                ? "If you ask about something a person should answer, like pricing, it can bring in a teammate. "
                : "A teammate will follow up by email on anything it cannot answer. "}
              The conversation is saved for {s.entity.name}’s team.
            </Alert>
            {s.call.goal && (
              <Typography variant="body2">
                <b>Your goal:</b> {s.call.goal}
              </Typography>
            )}
            <FormControlLabel
              control={
                <Checkbox checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              }
              label="I understand I am talking with an AI assistant"
            />
            <Button
              variant="contained"
              size="large"
              disabled={!accepted || start.isPending}
              onClick={() => start.mutate()}
            >
              {start.isPending ? "Joining…" : "Join the demo"}
            </Button>
          </Stack>
        </Card>
      </Box>,
    );
  }

  /* ----------------------------------------------------------- recap (P6) */
  if (s.call.status === "ended" && s.recap) {
    const r = s.recap;
    return frame(
      <Box sx={{ maxWidth: 720, mx: "auto", mt: { xs: 0, md: 4 } }}>
        <Typography variant="h2" component="h1">
          Thanks, {s.call.prospectName.split(" ")[0]}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.75, mb: 3 }}>
          Here is a short recap of your demo{r.durationSec ? ` (${duration(r.durationSec)})` : ""}.
        </Typography>
        <Stack spacing={2.5}>
          <Card sx={{ p: 3 }}>
            <Typography variant="overline" color="text.secondary">
              Summary
            </Typography>
            <Typography sx={{ mt: 0.5 }}>{r.summary}</Typography>
          </Card>
          {r.covered.length > 0 && (
            <Card sx={{ p: 3 }}>
              <Typography variant="overline" color="text.secondary">
                What you saw
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                {r.covered.map((c) => (
                  <Chip key={c.key} label={SCREEN_LABEL[c.key] ?? c.label} />
                ))}
              </Stack>
            </Card>
          )}
          {r.questions.length > 0 && (
            <Card sx={{ p: 3 }}>
              <Typography variant="overline" color="text.secondary">
                What you asked
              </Typography>
              <Stack spacing={0.5} sx={{ mt: 1 }}>
                {r.questions.map((x, i) => (
                  <Typography key={i} variant="body2">
                    • {x}
                  </Typography>
                ))}
              </Stack>
            </Card>
          )}
          {r.nextStep && (
            <Card sx={{ p: 3, borderColor: "primary.main" }}>
              <Typography variant="overline" color="text.secondary">
                Next step
              </Typography>
              <Typography sx={{ mt: 0.5, fontWeight: 600 }}>{r.nextStep}</Typography>
            </Card>
          )}
          <Typography variant="caption" textAlign="center">
            You can close this page now.
          </Typography>
        </Stack>
      </Box>,
    );
  }

  /* ----------------------------------------------------------- live (P3 to P5) */
  const h = s.handoff;
  const elapsed = s.call.startedAt
    ? Math.max(0, Math.floor((now - new Date(s.call.startedAt).getTime()) / 1000))
    : 0;
  const busy = send.isPending;
  const submit = (t: string) => {
    if (t.trim() && !busy) send.mutate(t.trim());
  };

  return (
    <CallRoom
      s={s}
      elapsed={elapsed}
      busy={busy}
      onSend={submit}
      onEnd={(rating) => end.mutate(rating)}
      ending={ending}
      setEnding={setEnding}
      endPending={end.isPending}
      token={token}
    />
  );
}
