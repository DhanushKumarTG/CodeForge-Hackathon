import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import VolumeUpOutlinedIcon from "@mui/icons-material/VolumeUpOutlined";
import VolumeOffOutlinedIcon from "@mui/icons-material/VolumeOffOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import AppsOutlinedIcon from "@mui/icons-material/AppsOutlined";
import { JuryAppGallery } from "@/components/jury/JuryAppGallery";
import { CallWindow } from "@/components/visuals/CallWindow";
import { ChatLog } from "@/components/app/ChatLog";
import { JuryCalendarShowcase } from "@/components/jury/JuryCalendarShowcase";
import { JuryWelcomeEntry } from "@/components/jury/JuryWelcomeEntry";
import { LearningFlow } from "@/components/app/LearningFlow";
import type { JurySalesCalendarMode } from "@/lib/jury-calendar-mock";
import { Logo, PageHeader, Section, StatCard, useToast } from "@/components/app/ui";
import { useJuryCallVoice } from "@/hooks/use-jury-call-voice";
import { playHandoffAlertSound, unlockHandoffAlertSound } from "@/lib/handoff-alert-sound";
import {
  JURY_DEMO_BEATS,
  JURY_LEARN_TICKS,
  juryProductAtLearnTick,
  juryProductDraft,
  juryScreenAt,
  juryTranscriptEvents,
} from "@/lib/jury-mock";

type Phase =
  | "welcome"
  | "learn"
  | "demo"
  | "call"
  | "handoff"
  | "calendar"
  | "report"
  | "appGallery";

const DEMO_FORM = {
  name: "Priya Sharma",
  email: "priya@acmedispatch.example",
  company: "Acme Dispatch",
  goal: "See dispatch board and approvals before we buy",
  mode: "team" as const,
};

export function JuryPrototype() {
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("welcome");
  const [product, setProduct] = useState(juryProductDraft);
  const [learnTick, setLearnTick] = useState(0);
  const [learnRunning, setLearnRunning] = useState(false);
  const [demoBeat, setDemoBeat] = useState(0);
  const [demoRunning, setDemoRunning] = useState(false);
  const [handoffJoined, setHandoffJoined] = useState(false);
  const [countdown, setCountdown] = useState(120);
  const [voiceOn, setVoiceOn] = useState(true);
  const [calendarMode, setCalendarMode] = useState<JurySalesCalendarMode>("free_now");
  const playRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const callActive = phase === "call" || (phase === "handoff" && handoffJoined);

  const advanceDemoBeat = useCallback(() => {
    setDemoBeat((b) => {
      if (b >= JURY_DEMO_BEATS.length - 1) {
        setDemoRunning(false);
        return b;
      }
      const next = b + 1;
      if (JURY_DEMO_BEATS[next]?.speaker === "teammate") {
        setDemoRunning(false);
        return b;
      }
      return next;
    });
  }, []);

  const { speaking: voiceSpeaking, reset: resetVoice, stop: stopVoice } = useJuryCallVoice(
    demoBeat,
    {
      enabled: voiceOn,
      active: callActive,
      onLineEnd: () => {
        if (demoRunning) advanceDemoBeat();
      },
    },
  );

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const log = useCallback(
    (msg: string) => {
      toast(msg, "info");
    },
    [toast],
  );

  useEffect(() => {
    if (!learnRunning) return;
    if (learnTick >= JURY_LEARN_TICKS) {
      setLearnRunning(false);
      setProduct(juryProductAtLearnTick(learnTick));
      log("Product map ready (mock)");
      return;
    }
    setProduct(juryProductAtLearnTick(learnTick));
    const t = setTimeout(() => setLearnTick((n) => n + 1), learnTick === 0 ? 400 : 900);
    timers.current.push(t);
    return () => clearTimeout(t);
  }, [learnRunning, learnTick, log]);

  useEffect(() => {
    if (!demoRunning || voiceOn) return;
    if (demoBeat >= JURY_DEMO_BEATS.length - 1) {
      setDemoRunning(false);
      return;
    }
    const ms = JURY_DEMO_BEATS[demoBeat + 1]?.speaker === "agent" ? 2400 : 1800;
    const t = setTimeout(() => advanceDemoBeat(), ms);
    timers.current.push(t);
    return () => clearTimeout(t);
  }, [demoRunning, demoBeat, voiceOn, advanceDemoBeat]);

  useEffect(() => {
    if (phase !== "handoff" || handoffJoined) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [phase, handoffJoined]);

  const reset = () => {
    clearTimers();
    stopVoice();
    resetVoice();
    playRef.current = false;
    setPhase("welcome");
    setProduct(juryProductDraft());
    setLearnTick(0);
    setLearnRunning(false);
    setDemoBeat(0);
    setDemoRunning(false);
    setHandoffJoined(false);
    setCountdown(120);
    setCalendarMode("free_now");
    log("Showcase reset");
  };

  const runLearn = () => {
    clearTimers();
    setPhase("learn");
    setLearnTick(0);
    setProduct(juryProductDraft());
    setLearnRunning(true);
    log("Mock learning started");
  };

  const runDemo = () => {
    setPhase("demo");
    log("Demo request form (mock)");
  };

  const startCall = () => {
    resetVoice();
    setHandoffJoined(false);
    setPhase("call");
    setDemoBeat(0);
    setDemoRunning(true);
    log("Live demo call (mock)");
  };

  const runHandoff = () => {
    unlockHandoffAlertSound();
    setPhase("handoff");
    setHandoffJoined(false);
    setCountdown(120);
    void playHandoffAlertSound();
    log("Handoff alert — pricing → sales (mock)");
  };

  const runAppGallery = () => {
    setPhase("appGallery");
    log("App UI tour (mock workspace screens)");
  };

  const runCalendar = () => {
    setPhase("calendar");
    log("Sales calendar — same UI as /app/calendar");
  };

  const joinHandoff = () => {
    setHandoffJoined(true);
    setPhase("call");
    setDemoBeat(JURY_DEMO_BEATS.length - 1);
    setDemoRunning(false);
    log("Teammate joined the call (mock)");
  };

  const runReport = () => {
    setPhase("report");
    log("Call report generated (mock)");
  };

  const playAll = async () => {
    if (playRef.current) return;
    playRef.current = true;
    reset();
    playRef.current = true;
    runLearn();
    await wait(JURY_LEARN_TICKS * 900 + 800);
    runDemo();
    await wait(1200);
    startCall();
    await wait(voiceOn ? JURY_DEMO_BEATS.length * 4500 : JURY_DEMO_BEATS.length * 2000);
    runHandoff();
    await wait(2200);
    joinHandoff();
    await wait(2800);
    runReport();
    playRef.current = false;
  };

  const beat = JURY_DEMO_BEATS[demoBeat] ?? JURY_DEMO_BEATS[0]!;
  const activeSpeaker = voiceSpeaking ?? beat.speaker;
  const teammateInCall = handoffJoined || Boolean(beat.joinedSales);
  const showJoiningTile = Boolean(beat.joining) && !handoffJoined;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateColumns: { xs: "1fr", lg: "300px 1fr" },
        bgcolor: "background.default",
      }}
    >
      <Box
        sx={{
          borderRight: { lg: 1 },
          borderColor: "divider",
          borderBottom: { xs: 1, lg: 0 },
          p: 2.5,
          position: { lg: "sticky" },
          top: 0,
          alignSelf: "start",
          maxHeight: { lg: "100vh" },
          overflow: "auto",
        }}
      >
        <Logo size={28} />
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          Jury prototype · uses production UI components
        </Typography>
        <Chip size="small" label="Sample data" color="warning" variant="outlined" sx={{ mt: 1 }} />

        <Typography variant="overline" color="text.secondary" sx={{ mt: 2, display: "block" }}>
          Mock flows
        </Typography>
        <Stack spacing={1} sx={{ mt: 1 }}>
          <Button
            variant="contained"
            startIcon={<TravelExploreOutlinedIcon />}
            onClick={runLearn}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Run mock learning
          </Button>
          <Button
            variant="outlined"
            startIcon={<SmartToyOutlinedIcon />}
            onClick={runDemo}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Open mock demo request
          </Button>
          <Button
            variant="outlined"
            startIcon={<AppsOutlinedIcon />}
            onClick={runAppGallery}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Browse app screens
          </Button>
          <Button
            variant="outlined"
            startIcon={<CalendarMonthOutlinedIcon />}
            onClick={runCalendar}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Calendar &amp; availability
          </Button>
          <Button
            variant="outlined"
            startIcon={<GroupsOutlinedIcon />}
            onClick={() => {
              if (phase !== "call") startCall();
              setDemoBeat(5);
              setDemoRunning(false);
              runHandoff();
            }}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Trigger human in the loop
          </Button>
          <Button
            variant="outlined"
            startIcon={<SummarizeOutlinedIcon />}
            onClick={runReport}
            fullWidth
            sx={{ justifyContent: "flex-start" }}
          >
            Show mock call report
          </Button>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <Button
            size="small"
            startIcon={<PlayArrowRoundedIcon />}
            onClick={() => void playAll()}
            fullWidth
          >
            Play all
          </Button>
          <Button size="small" startIcon={<RestartAltIcon />} onClick={reset} fullWidth>
            Reset
          </Button>
        </Stack>
        <Button
          size="small"
          variant="text"
          sx={{ mt: 1 }}
          startIcon={voiceOn ? <VolumeUpOutlinedIcon /> : <VolumeOffOutlinedIcon />}
          onClick={() => setVoiceOn((v) => !v)}
          fullWidth
        >
          {voiceOn ? "Voice on (browser TTS)" : "Voice off"}
        </Button>
      </Box>

      <Box
        sx={{
          p: phase === "welcome" || phase === "appGallery" ? 0 : { xs: 2, md: 3 },
          minWidth: 0,
        }}
      >
        {phase === "welcome" && <JuryWelcomeEntry />}

        {phase === "appGallery" && <JuryAppGallery />}

        {phase === "learn" && (
          <>
            <PageHeader
              title="Product learning"
              subtitle="LearningFlow on the Product page — mock crawler progress."
            />
            <Card sx={{ p: { xs: 2, sm: 3 } }}>
              <LearningFlow p={product} />
            </Card>
          </>
        )}

        {phase === "demo" && (
          <Box sx={{ maxWidth: 560, mx: "auto", pt: 2 }}>
            <Stack alignItems="center" sx={{ mb: 2 }}>
              <Logo size={34} />
            </Stack>
            <Card sx={{ p: { xs: 2.5, sm: 4 } }}>
              <Typography variant="h2" component="h1">
                See TaskNest in action
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 0.75, mb: 2 }}>
                A live demo from TaskNest, starting in about a minute. No sign-up.
              </Typography>
              <Alert severity="info" sx={{ mb: 2 }}>
                MetaMate, an AI assistant, presents this demo and may bring in a teammate.
              </Alert>
              <Stack spacing={2}>
                <TextField label="Your name" value={DEMO_FORM.name} InputProps={{ readOnly: true }} />
                <TextField
                  label="Work email"
                  value={DEMO_FORM.email}
                  InputProps={{ readOnly: true }}
                />
                <TextField label="Company" value={DEMO_FORM.company} InputProps={{ readOnly: true }} />
                <TextField label="Goal" value={DEMO_FORM.goal} InputProps={{ readOnly: true }} />
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                    Who should be on the call?
                  </Typography>
                  <RadioGroup value={DEMO_FORM.mode}>
                    <FormControlLabel
                      value="team"
                      control={<Radio checked readOnly />}
                      label="MetaMate and a teammate when needed"
                    />
                    <FormControlLabel
                      value="solo"
                      control={<Radio disabled />}
                      label="MetaMate only (email follow-up)"
                    />
                  </RadioGroup>
                </Box>
                <Button variant="contained" size="large" onClick={startCall}>
                  Start my demo
                </Button>
              </Stack>
            </Card>
          </Box>
        )}

        {callActive && (
          <>
            <PageHeader
              title="Live demo call"
              subtitle="Spoken lines use browser text-to-speech; transcript matches the real ChatLog."
              actions={
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      setDemoRunning(false);
                      setDemoBeat((b) => Math.min(b + 1, JURY_DEMO_BEATS.length - 1));
                    }}
                  >
                    Next beat
                  </Button>
                  {!handoffJoined && demoBeat >= 6 && demoBeat < 8 && (
                    <Button size="small" variant="contained" color="warning" onClick={runHandoff}>
                      Offer handoff
                    </Button>
                  )}
                </Stack>
              }
            />
            <Grid container spacing={2} sx={{ maxWidth: 1200, mx: "auto" }}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <CallWindow
                  className="w-full"
                  state={juryScreenAt(demoBeat)}
                  speaker={activeSpeaker}
                  caption={beat.caption}
                  joining={showJoiningTile}
                  teammateJoined={teammateInCall}
                  joinLabel="Priya · Sales"
                  joinInitials="PS"
                />
              </Grid>
              <Grid size={{ xs: 12, lg: 5 }}>
                <Card sx={{ p: 2, height: "100%" }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                    Voice transcript
                  </Typography>
                  <ChatLog
                    me="prospect"
                    height={420}
                    events={juryTranscriptEvents(demoBeat, handoffJoined)}
                  />
                </Card>
              </Grid>
            </Grid>
          </>
        )}

        {phase === "calendar" && (
          <>
            <PageHeader
              title="My calendar"
              subtitle="Production /app/calendar — MetaMate checks free/busy before live handoff or books the next slot."
            />
            <Card sx={{ p: { xs: 2, sm: 3 }, maxWidth: 900 }}>
              <JuryCalendarShowcase
                mode={calendarMode}
                onModeChange={setCalendarMode}
              />
            </Card>
          </>
        )}

        {phase === "handoff" && !handoffJoined && (
          <>
            <PageHeader
              title="Handoff routing"
              subtitle="My alerts plus calendar availability (Google Calendar + in-app blocks)."
            />
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, lg: 7 }}>
            <Card
              sx={{
                p: 2.5,
                borderColor: "warning.main",
                boxShadow: (t) => `0 0 0 3px ${t.palette.warning.main}22`,
              }}
            >
              <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <NotificationsActiveOutlinedIcon color="warning" />
                  <Box>
                    <Typography variant="h4">Priya Sharma, Acme Dispatch needs you</Typography>
                    <Typography color="text.secondary">
                      Topic: Pricing and terms. They are on a live demo right now.
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{ ml: { md: "auto" } }}>
                  <Chip
                    color={countdown <= 15 ? "error" : "warning"}
                    label={`${countdown}s left`}
                    sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}
                  />
                  <Button variant="text">Can't join</Button>
                  <Button
                    variant="contained"
                    size="large"
                    onClick={joinHandoff}
                    disabled={calendarMode !== "free_now"}
                  >
                    Join the call
                  </Button>
                </Stack>
              </Stack>
              {calendarMode !== "free_now" && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  Sales is not free now — MetaMate would offer the next calendar slot instead of a
                  live join.
                </Alert>
              )}
              <Divider sx={{ my: 2 }} />
              <Typography
                variant="overline"
                sx={{ color: "primary.main", letterSpacing: "0.14em" }}
              >
                Brief · sent to sales lead
              </Typography>
              <Box
                component="dl"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "7.5rem 1fr",
                  gap: 1,
                  m: 0,
                  mt: 1,
                  fontSize: 14,
                }}
              >
                {[
                  ["Prospect", "Priya, Acme Dispatch"],
                  ["Asked", "Price for 25 users with custom approval flow"],
                  ["Shown so far", "Team filter, task panel"],
                ].map(([k, v]) => (
                  <Box key={k} sx={{ display: "contents" }}>
                    <Typography component="dt" color="text.secondary">
                      {k}
                    </Typography>
                    <Typography component="dd" sx={{ m: 0 }}>
                      {v}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Card>
              </Grid>
              <Grid size={{ xs: 12, lg: 5 }}>
                <Card sx={{ p: 2 }}>
                  <JuryCalendarShowcase
                    mode={calendarMode}
                    onModeChange={setCalendarMode}
                    compact
                  />
                </Card>
              </Grid>
            </Grid>
          </>
        )}

        {phase === "report" && (
          <>
            <PageHeader
              title="Priya Sharma"
              subtitle="Acme Dispatch · TaskNest · Mock call report"
              actions={<Chip label="Ended" color="default" variant="outlined" />}
            />
            <Section title="Summary">
              <Typography>
                Prospect asked about pricing for 25 seats with a custom approval flow. MetaMate
                handed off to sales after consent. Team filter and task panel were demonstrated.
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
                <Chip variant="outlined" label="Team mode" />
                <Chip color="primary" label="Next step: Send pricing options" />
              </Stack>
            </Section>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard label="Length" value="8m 12s" />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard label="Questions" value="3" />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard label="Handoffs" value="1" />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatCard label="Interest score" value="82" />
              </Grid>
            </Grid>
            <Section title="Product Voice signal">
              <Alert severity="warning" icon={false}>
                Custom approval SLA unclear on pricing page — <strong>new signal</strong> (sample)
              </Alert>
            </Section>
          </>
        )}
      </Box>
    </Box>
  );
}

function wait(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}