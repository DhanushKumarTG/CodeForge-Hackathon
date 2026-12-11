import { useEffect, useState } from "react";
import { Link as RouterLink, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SendIcon from "@mui/icons-material/Send";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import { api, POLL_MS } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { WhisperPanel } from "@/components/app/WhisperPanel";
import { SCREEN_LABEL } from "@/lib/format";
import type { HandoffDetail } from "@/lib/types";
import { ChatLog } from "@/components/app/ChatLog";
import { ProductWindow } from "@/components/app/ScreenRenderer";
import { ErrorState, PageLoading, Section, StatusChip, useToast } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/handoff/$handoffId")({
  head: () => ({ meta: [{ title: "Live call · MetaMate" }] }),
  component: HandoffPage,
});

function HandoffPage() {
  const { handoffId } = Route.useParams();
  const theme = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { me } = useAuth();
  // The prospect's video room, joined as this teammate. Leaving it hands the call back to MetaMate.
  const openRoom = (token: string, replace = false) =>
    navigate({
      to: "/meeting/$token",
      params: { token },
      search: { name: me.fullName, handoff: handoffId },
      // Replacing this page means the browser's back button goes to the alerts, not into a redirect.
      replace,
    });
  const [text, setText] = useState("");
  const [next, setNext] = useState("");
  const q = useQuery({
    queryKey: ["handoff", handoffId],
    queryFn: () => api.get<HandoffDetail>(`/handoffs/${handoffId}`),
    refetchInterval: POLL_MS,
  });
  const done = (d: HandoffDetail) => qc.setQueryData(["handoff", handoffId], d);
  const fail = (e: Error) => toast(e.message, "error");

  const accept = useMutation({
    mutationFn: () => api.post<HandoffDetail>(`/handoffs/${handoffId}/accept`),
    onSuccess: (d) => {
      done(d);
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: fail,
  });
  const decline = useMutation({
    mutationFn: () => api.post(`/handoffs/${handoffId}/decline`),
    onSuccess: () => {
      toast("Declined", "info");
      qc.invalidateQueries({ queryKey: ["handoff", handoffId] });
    },
    onError: fail,
  });
  const say = useMutation({
    mutationFn: (t: string) =>
      api.post<HandoffDetail>(`/handoffs/${handoffId}/message`, { text: t }),
    onSuccess: (d) => {
      done(d);
      setText("");
    },
    onError: fail,
  });
  const show = useMutation({
    mutationFn: (screen: string) =>
      api.post<HandoffDetail>(`/handoffs/${handoffId}/screen`, { screen }),
    onSuccess: done,
    onError: fail,
  });
  const finish = useMutation({
    mutationFn: () => api.post(`/handoffs/${handoffId}/complete`, { nextStep: next || undefined }),
    onSuccess: () => {
      toast("You left the call. MetaMate is back with the prospect.");
      qc.invalidateQueries({ queryKey: ["handoff", handoffId] });
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: fail,
  });

  // A joined teammate works from the video room, whichever page they accepted on. Only once per handoff,
  // so coming back here (or a room that fails to connect) shows this page instead of bouncing back.
  const roomToken =
    q.data?.status === "joined" && q.data.callStatus === "live" ? q.data.meetingToken : null;
  useEffect(() => {
    const seen = `mm-room-opened:${handoffId}`;
    if (!roomToken || sessionStorage.getItem(seen)) return;
    sessionStorage.setItem(seen, "1");
    openRoom(roomToken, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomToken, handoffId]);

  const [left, setLeft] = useState(0);
  useEffect(() => {
    setLeft(q.data?.secondsLeft ?? 0);
  }, [q.data?.secondsLeft, q.dataUpdatedAt]);
  useEffect(() => {
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  const live = d.status === "joined" && d.callStatus === "live";
  const b = d.brief;

  return (
    <>
      <Button
        component={RouterLink}
        to="/app/inbox"
        startIcon={<ArrowBackIcon />}
        variant="text"
        sx={{ mb: 1, ml: -1 }}
      >
        My alerts
      </Button>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h2" component="h1">
            {b.prospect.name}
            {b.prospect.company ? `, ${b.prospect.company}` : ""}
          </Typography>
          <Typography color="text.secondary">
            {d.topicLabel} · {d.product}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center">
          {live && d.meetingToken && (
            <Button
              variant="contained"
              startIcon={<VideocamOutlinedIcon />}
              onClick={() => openRoom(d.meetingToken!)}
            >
              Join the video room
            </Button>
          )}
          {live && <Chip color="primary" label="You are live" />}
          <StatusChip status={d.status} />
        </Stack>
      </Stack>

      {d.status === "invited" && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Stack direction="row" spacing={1}>
              <Button color="inherit" onClick={() => decline.mutate()} disabled={decline.isPending}>
                Can’t join
              </Button>
              <Button
                variant="contained"
                onClick={() => accept.mutate()}
                disabled={accept.isPending || left === 0}
              >
                Join the call
              </Button>
            </Stack>
          }
        >
          {left > 0
            ? `${left}s left to answer. Read the brief, then join.`
            : "This invitation has expired."}
        </Alert>
      )}
      {d.status !== "invited" && d.status !== "joined" && (
        <Alert severity="info" sx={{ mb: 3 }}>
          This handoff is {d.status.replace("_", " ")}. You can still read the brief.
        </Alert>
      )}
      {d.status === "joined" && d.callStatus === "ended" && (
        <Alert severity="info" sx={{ mb: 3 }}>
          The prospect has left the call.
        </Alert>
      )}

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 3 }}>
          <Section title="Brief" subtitle="Everything so far, so you do not have to ask again">
            <Stack spacing={2}>
              {b.prospect.goal && (
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Their goal
                  </Typography>
                  <Typography variant="body2">{b.prospect.goal}</Typography>
                </Box>
              )}
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Contact
                </Typography>
                <Typography variant="body2">{b.prospect.email}</Typography>
              </Box>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Asked
                </Typography>
                {b.asked.length ? (
                  b.asked.map((a, i) => (
                    <Typography key={i} variant="body2" sx={{ mt: 0.5 }}>
                      • {a.text}
                    </Typography>
                  ))
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Nothing yet
                  </Typography>
                )}
              </Box>
              {b.gaps.length > 0 && (
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Missing features
                  </Typography>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                    {b.gaps.map((g) => (
                      <Chip key={g.feature} size="small" color="secondary" label={g.feature} />
                    ))}
                  </Stack>
                </Box>
              )}
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Already shown
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                  {b.covered.map((s) => (
                    <Chip key={s} size="small" variant="outlined" label={SCREEN_LABEL[s] ?? s} />
                  ))}
                </Stack>
              </Box>
            </Stack>
          </Section>
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Stack spacing={2.5}>
            <ProductWindow screen={d.screen} url={d.productUrl} />
            {live && (
              <Stack
                direction="row"
                spacing={1}
                flexWrap="wrap"
                useFlexGap
                aria-label="Change the shared screen"
              >
                {d.screens.map((s) => (
                  <Chip
                    key={s.key}
                    label={SCREEN_LABEL[s.key] ?? s.label}
                    clickable
                    color={d.screen === s.key ? "primary" : "default"}
                    variant={d.screen === s.key ? "filled" : "outlined"}
                    onClick={() => show.mutate(s.key)}
                  />
                ))}
              </Stack>
            )}
            <Card sx={{ p: 2 }}>
              <ChatLog events={d.events} me="teammate" height={260} />
              {live && (
                <Box
                  component="form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (text.trim()) say.mutate(text.trim());
                  }}
                  sx={{ mt: 1.5 }}
                >
                  <TextField
                    placeholder="Say something to the prospect"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    slotProps={{
                      htmlInput: { maxLength: 500 },
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              type="submit"
                              aria-label="Send"
                              disabled={!text.trim() || say.isPending}
                            >
                              <SendIcon />
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                </Box>
              )}
            </Card>
            {live && (
              <Card sx={{ p: 2 }}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <TextField
                    label="Agreed next step (optional)"
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                    placeholder="Send a quote by Friday"
                  />
                  <Button
                    variant="outlined"
                    color="inherit"
                    sx={{ flexShrink: 0 }}
                    onClick={() => finish.mutate()}
                    disabled={finish.isPending}
                  >
                    Leave the call
                  </Button>
                </Stack>
              </Card>
            )}
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 3 }}>
          <Card sx={{ p: 2.5, borderColor: theme.palette.violet, bgcolor: "background.paper" }}>
            <WhisperPanel items={d.whisper} />
          </Card>
        </Grid>
      </Grid>
    </>
  );
}
