import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Badge,
  ButtonBase,
  Avatar,
  Popover,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  LinearProgress,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import CallEndOutlinedIcon from "@mui/icons-material/CallEndOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CloseIcon from "@mui/icons-material/Close";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import MicOutlinedIcon from "@mui/icons-material/MicOutlined";
import MicOffOutlinedIcon from "@mui/icons-material/MicOffOutlined";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import PresentToAllOutlinedIcon from "@mui/icons-material/PresentToAllOutlined";
import SubtitlesOutlinedIcon from "@mui/icons-material/SubtitlesOutlined";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import VideocamOffOutlinedIcon from "@mui/icons-material/VideocamOffOutlined";
import { alpha } from "@mui/material/styles";
import {
  LocalVideoTrack,
  Room,
  RoomEvent,
  Track,
  type Participant,
  type RemoteAudioTrack,
  type RemoteVideoTrack,
} from "livekit-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import {
  AgentChat,
  useHandoffAgent,
  useMeetingAgent,
  type MeetingAgent,
} from "@/components/app/call/MeetingAgent";
import { CallFeedbackForm } from "@/components/app/call/CallFeedbackForm";
import { WhisperPanel } from "@/components/app/WhisperPanel";
import type { CallFeedbackInput, HandoffDetail } from "@/lib/types";
import { useAgentVoice } from "@/hooks/use-agent-media";
import { VOICE } from "@/lib/voice-config";
import { fixNames, isEcho, useCallVoice } from "@/components/app/call/useCallVoice";
import { RemoteImage } from "@/components/app/ScreenRenderer";
import { ErrorState } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/meeting/$token")({
  // `?name=` lets a signed-in teammate who chose "Try it as a prospect" skip the name box.
  validateSearch: (
    s: Record<string, unknown>,
  ): { name?: string; call?: string; handoff?: string } => ({
    // A signed-in teammate who accepted a handoff joins the room through it instead of as a visitor.
    ...(typeof s["handoff"] === "string" && /^[0-9a-f-]{36}$/i.test(s["handoff"])
      ? { handoff: s["handoff"] }
      : {}),
    ...(typeof s["name"] === "string" && s["name"].trim()
      ? { name: s["name"].trim().slice(0, 80) }
      : {}),
    // The demo request made on the form, so MetaMate knows who is here and what they want.
    ...(typeof s["call"] === "string" && /^[A-Za-z0-9_-]{20,80}$/.test(s["call"])
      ? { call: s["call"] }
      : {}),
  }),
  head: () => ({ meta: [{ title: "Join meeting · MetaMate" }] }),
  component: MeetingPage,
});

interface MeetingDetails {
  id: string;
  productName: string;
  productUrl: string;
  status: "created" | "active" | "ended";
  createdAt: string;
}

interface JoinCredentials {
  serverUrl: string;
  token: string;
}

function MeetingPage() {
  const { token } = Route.useParams();
  const { name: nameFromLink, call: callFromLink, handoff } = Route.useSearch();
  const navigate = useNavigate();
  const [name, setName] = useState(nameFromLink ?? "");
  const auto = useRef(false);
  const [credentials, setCredentials] = useState<JoinCredentials | null>(null);
  const [left, setLeft] = useState(false);
  // The demo token of the call just left; feedback is stored against its session on the backend.
  const [feedbackToken, setFeedbackToken] = useState<string | undefined>();
  const [feedbackDone, setFeedbackDone] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const submitFeedback = useMutation({
    mutationFn: (feedback: CallFeedbackInput) => {
      if (!feedbackToken) return Promise.resolve();
      return api.post(`/demo/${feedbackToken}/feedback`, feedback);
    },
    onSuccess: () => {
      setFeedbackDone(true);
      setFeedbackError(null);
    },
    onError: (e: Error) => setFeedbackError(e.message),
  });
  const meeting = useQuery({
    queryKey: ["public-meeting", token],
    queryFn: () => api.get<MeetingDetails>(`/meetings/${token}`),
    retry: false,
  });
  const join = useMutation({
    mutationFn: () => api.post<JoinCredentials>(`/meetings/${token}/join`, { name: name.trim() }),
    onSuccess: (value) => {
      setLeft(false);
      setFeedbackDone(false);
      setFeedbackError(null);
      setFeedbackToken(undefined);
      setCredentials(value);
    },
  });

  // A name in the link means the person already chose who they are: join straight away, once.
  useEffect(() => {
    if (nameFromLink && meeting.data && meeting.data.status !== "ended" && !auto.current) {
      auto.current = true;
      join.mutate();
    }
  }, [nameFromLink, meeting.data, join]);

  return (
    <Box
      sx={{
        height: "100dvh",
        maxHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        bgcolor: "background.default",
        color: "text.primary",
        // A soft brand glow behind the room (violet for the AI, lime for the product) in either theme.
        backgroundImage: credentials
          ? (t) =>
              `radial-gradient(60% 50% at 100% 0%, ${alpha(t.palette.ai, 0.14)}, transparent 70%), radial-gradient(50% 45% at 0% 100%, ${alpha(t.palette.primary.main, 0.1)}, transparent 70%)`
          : "none",
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: credentials ? "none" : 1050,
          flex: 1,
          minHeight: 0,
          mx: "auto",
          p: credentials ? { xs: 1, md: 1.5 } : { xs: 2, md: 4 },
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >
        {meeting.isLoading ? (
          <Box sx={{ flex: 1, display: "grid", placeItems: "center" }}>
            <CircularProgress />
          </Box>
        ) : meeting.isError ? (
          <Box sx={{ maxWidth: 520, mx: "auto", mt: 6 }}>
            <ErrorState error={meeting.error} />
            <Typography color="text.secondary" sx={{ mt: 2 }}>
              Ask the person who shared this link for a valid meeting URL.
            </Typography>
          </Box>
        ) : meeting.data?.status === "ended" ? (
          <Alert severity="info">This meeting has ended.</Alert>
        ) : credentials && handoff ? (
          <TeammateMeeting
            handoffId={handoff}
            credentials={credentials}
            demoUrl={meeting.data?.productUrl}
            productName={meeting.data?.productName ?? "product"}
            // The teammate goes back to their alerts; the feedback form is for prospects.
            onLeave={() => navigate({ to: "/app/inbox" })}
          />
        ) : credentials ? (
          <VisitorMeeting
            credentials={credentials}
            meetingToken={token}
            callFromForm={callFromLink}
            visitorName={name.trim()}
            demoUrl={meeting.data?.productUrl}
            productName={meeting.data?.productName ?? "product"}
            onLeave={(endedToken) => {
              setFeedbackToken(endedToken);
              setCredentials(null);
              setLeft(true);
            }}
          />
        ) : left && feedbackDone ? (
          <Box sx={{ maxWidth: 420, mx: "auto", my: "auto", textAlign: "center", px: 2 }}>
            <Stack alignItems="center" spacing={1.5}>
              <CheckCircleOutlineRoundedIcon sx={{ fontSize: 48, color: "primary.main" }} />
              <Typography variant="h2" component="h1" sx={{ fontSize: { xs: 24, sm: 30 } }}>
                Thanks for the feedback
              </Typography>
              <Typography color="text.secondary">
                It helps us make every demo a little better. You can close this page now.
              </Typography>
              <Button
                variant="outlined"
                onClick={() => {
                  setLeft(false);
                  setFeedbackDone(false);
                  setFeedbackError(null);
                  setName("");
                }}
                sx={{ mt: 1 }}
              >
                Join another demo
              </Button>
            </Stack>
          </Box>
        ) : left ? (
          // Right after leaving, show the short feedback card instead of the join form.
          <CallFeedbackForm
            productName={meeting.data?.productName ?? "product"}
            submitting={submitFeedback.isPending}
            error={feedbackError}
            onSubmit={(feedback) => submitFeedback.mutate(feedback)}
            onSkip={() => setFeedbackDone(true)}
          />
        ) : nameFromLink && !left && !join.isError ? (
          // Arrived from the demo form: the name is already known and the join happens by itself,
          // so show a calm loading screen instead of a form that would flash for a second.
          <Box sx={{ flex: 1, display: "grid", placeItems: "center" }}>
            <Stack alignItems="center" spacing={2}>
              <CircularProgress />
              <Typography color="text.secondary">
                Joining your {meeting.data?.productName} demo…
              </Typography>
            </Stack>
          </Box>
        ) : (
          <Card
            sx={{
              maxWidth: 520,
              width: "100%",
              mx: "auto",
              my: "auto",
              p: { xs: 2.5, sm: 4 },
              overflow: "auto",
            }}
          >
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="h2" component="h1">
                  Join {meeting.data?.productName}
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                  Enter your name to join this live product demo.
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mt: 1 }}
                >
                  MetaMate, an AI assistant, presents this demo and may bring in a teammate. By
                  joining you agree to talk with an AI.
                </Typography>
              </Box>
              {join.isError && <Alert severity="error">{join.error.message}</Alert>}
              <TextField
                label="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                inputProps={{ maxLength: 80 }}
              />
              <Button
                variant="contained"
                size="large"
                disabled={!name.trim() || join.isPending}
                onClick={() => join.mutate()}
              >
                {join.isPending ? "Joining…" : "Join meeting"}
              </Button>
            </Stack>
          </Card>
        )}
      </Box>
    </Box>
  );
}

interface VideoTile {
  id: string;
  participantId: string;
  name: string;
  track: LocalVideoTrack | RemoteVideoTrack;
}

interface AudioItem {
  id: string;
  participantId: string;
  track: RemoteAudioTrack;
}

interface MeetingPerson {
  id: string;
  name: string;
  isLocal: boolean;
  /** MetaMate: the AI presenter, listed like any other participant. */
  ai?: boolean;
}

/**
 * A LiveKit Cloud voice agent can auto-join a room under an "agent-…" identity. MetaMate is the only
 * presenter, so such a participant is not listed and its audio is never played.
 */
const isForeignAgent = (p: { identity: string; isAgent?: boolean }) =>
  p.isAgent === true || p.identity.startsWith("agent-");

const displayName = (p: Participant) => (p.isAgent ? "MetaMate (AI)" : p.name || p.identity);

function safeHttpUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function VideoElement({ track, muted }: { track: VideoTile["track"]; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const element = ref.current;
    track.attach(element);
    element.autoplay = true;
    element.playsInline = true;
    element.muted = muted;
    return () => {
      track.detach(element);
    };
  }, [track, muted]);
  return <video ref={ref} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
}

function AudioElement({ track }: { track: RemoteAudioTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const element = track.attach(ref.current);
    element.autoplay = true;
    return () => {
      track.detach(element);
    };
  }, [track]);
  return <audio ref={ref} />;
}

const PULSE = {
  "@media (prefers-reduced-motion: no-preference)": {
    "@keyframes mmPulse": {
      "0%": { opacity: 0.9, transform: "scale(1)" },
      "100%": { opacity: 0, transform: "scale(1.35)" },
    },
    "@keyframes mmBar": {
      "0%, 100%": { transform: "scaleY(0.35)" },
      "50%": { transform: "scaleY(1)" },
    },
  },
};

/**
 * A small sound wave: five bars of different heights rising and falling out of step. It marks whoever
 * is speaking, a person or MetaMate. With reduced motion it stays as still, uneven bars.
 */
function Voice({ size = 12 }: { size?: number }) {
  const heights = [0.45, 0.8, 1, 0.65, 0.4];
  return (
    <Stack
      direction="row"
      spacing={`${Math.max(1, size / 8)}px`}
      alignItems="center"
      sx={{ height: size, ...PULSE }}
      role="img"
      aria-label="Speaking"
    >
      {heights.map((h, i) => (
        <Box
          key={i}
          sx={{
            width: Math.max(2, size / 5),
            height: size * h,
            borderRadius: 1,
            bgcolor: "currentColor",
            transformOrigin: "center",
            animation: `mmBar ${0.7 + (i % 3) * 0.15}s ease-in-out ${i * 0.11}s infinite`,
          }}
        />
      ))}
    </Stack>
  );
}

function ParticipantGrid({
  people,
  videos,
  speakingIds,
  fill,
  pinnedId,
  onPin,
}: {
  people: MeetingPerson[];
  videos: VideoTile[];
  /** Ids of everyone who is speaking right now (MetaMate included). */
  speakingIds: ReadonlySet<string>;
  /** Stretch the tiles to use all the height they are given, instead of keeping a fixed shape. */
  fill: boolean;
  /** The person kept large at the top of the list, if anyone. */
  pinnedId: string | null;
  onPin: (id: string | null) => void;
}) {
  // A pinned person is on the main screen, so the strip shows everyone else plus the shared screen.
  const pinned = people.some((person) => person.id === pinnedId);
  const ordered = pinned ? people.filter((person) => person.id !== pinnedId) : people;
  return (
    <Box
      aria-label="People in the meeting"
      sx={{
        display: "grid",
        gridTemplateColumns: fill ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
        gridAutoRows: fill ? "minmax(130px, 1fr)" : "auto",
        gap: 1,
        alignContent: "start",
        ...(fill ? { flex: 1, minHeight: 0, overflowY: "auto" } : {}),
      }}
    >
      {pinned && (
        <ButtonBase
          onClick={() => onPin(null)}
          aria-label="Show MetaMate's shared screen on the main screen"
          sx={{
            ...(fill ? {} : { aspectRatio: "4 / 3" }),
            minWidth: 0,
            borderRadius: 2,
            border: 1,
            borderColor: (t) => alpha(t.palette.ai, 0.55),
            bgcolor: "elevated",
            display: "flex",
            flexDirection: "column",
            gap: 0.75,
            color: "text.primary",
            transition: "background-color .15s",
            "&:hover": { bgcolor: "action.hover" },
          }}
        >
          <PresentToAllOutlinedIcon sx={{ color: "aiText" }} />
          <Typography variant="caption" sx={{ fontWeight: 600, color: "inherit" }}>
            MetaMate's screen
          </Typography>
          <Typography variant="caption">Click to bring it back</Typography>
        </ButtonBase>
      )}
      {ordered.map((person) => {
        const video = videos.find((item) => item.participantId === person.id);
        const speaking = speakingIds.has(person.id);
        const initials = person.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase();
        return (
          <Box
            key={person.id}
            sx={{
              position: "relative",
              ...(fill ? {} : { aspectRatio: "4 / 3" }),
              "&:hover .mm-pin, &:focus-within .mm-pin": { opacity: 1 },
              minWidth: 0,
              overflow: "hidden",
              borderRadius: 2,
              bgcolor: "elevated",
              border: 1,
              borderColor: person.ai ? (t) => alpha(t.palette.ai, 0.55) : "divider",
              boxShadow: speaking
                ? (t) =>
                    `0 0 0 3px ${alpha(person.ai ? t.palette.ai : t.palette.primary.main, 0.5)}`
                : "none",
              transition: "box-shadow .2s, border-color .2s",
              backgroundImage: person.ai
                ? (t) => `linear-gradient(160deg, ${alpha(t.palette.ai, 0.2)}, transparent 70%)`
                : "none",
            }}
          >
            {video ? (
              <VideoElement track={video.track} muted={person.isLocal} />
            ) : (
              <Box sx={{ height: "100%", display: "grid", placeItems: "center" }}>
                <Box sx={{ position: "relative", display: "grid", placeItems: "center" }}>
                  <Avatar
                    sx={{
                      width: 48,
                      height: 48,
                      bgcolor: person.ai ? "ai" : "action.selected",
                      color: person.ai ? "#fff" : "text.primary",
                      fontSize: 16,
                      fontWeight: 600,
                    }}
                  >
                    {person.ai ? <AutoAwesomeIcon /> : initials || "?"}
                  </Avatar>
                </Box>
              </Box>
            )}
            <Tooltip title="Pin to the main screen">
              <IconButton
                className="mm-pin"
                size="small"
                aria-label={`Pin ${person.name}`}
                onClick={() => onPin(person.id)}
                sx={{
                  position: "absolute",
                  top: 6,
                  left: 6,
                  width: 26,
                  height: 26,
                  color: "#fff",
                  bgcolor: alpha("#000", 0.55),
                  backdropFilter: "blur(6px)",
                  opacity: 0,
                  transition: "opacity .15s",
                  "@media (hover: none)": { opacity: 1 },
                  "&:hover": { bgcolor: alpha("#000", 0.75) },
                }}
              >
                <PushPinOutlinedIcon sx={{ fontSize: 15 }} />
              </IconButton>
            </Tooltip>
            {person.ai && (
              <Tooltip title="MetaMate is sharing its screen">
                <Box
                  sx={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "ai",
                    color: "#fff",
                  }}
                >
                  <PresentToAllOutlinedIcon sx={{ fontSize: 15 }} />
                </Box>
              </Tooltip>
            )}
            <Stack
              direction="row"
              alignItems="center"
              spacing={0.75}
              sx={{
                position: "absolute",
                left: 6,
                bottom: 6,
                maxWidth: "calc(100% - 12px)",
                px: 1,
                py: 0.25,
                borderRadius: 99,
                bgcolor: alpha("#000", 0.6),
                color: "#fff",
                backdropFilter: "blur(6px)",
              }}
            >
              {speaking && (
                <Box sx={{ color: person.ai ? "ai" : "primary.main", display: "flex" }}>
                  <Voice />
                </Box>
              )}
              <Typography
                variant="caption"
                noWrap
                sx={{ color: "inherit", fontSize: 11, fontWeight: 600 }}
              >
                {person.name}
                {person.isLocal ? " (you)" : ""}
              </Typography>
              {person.ai && (
                <Typography
                  component="span"
                  sx={{
                    px: 0.5,
                    borderRadius: 0.75,
                    bgcolor: "ai",
                    color: "#fff",
                    fontSize: 9,
                    fontWeight: 700,
                    lineHeight: "14px",
                  }}
                >
                  AI
                </Typography>
              )}
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}

/**
 * A pinned person on the main screen: their camera (or avatar) fills the stage, the way a pinned tile does
 * in any meeting app. MetaMate's own tile shows what it last said, so the pin is useful for it too.
 */
function PersonStage({
  person,
  video,
  speaking,
  caption,
  onUnpin,
}: {
  person: MeetingPerson;
  video: VideoTile | undefined;
  speaking: boolean;
  caption: string | undefined;
  onUnpin: () => void;
}) {
  return (
    <Card
      sx={{
        position: "relative",
        minHeight: 0,
        overflow: "hidden",
        borderRadius: 3,
        bgcolor: "elevated",
        borderColor: person.ai ? (t) => alpha(t.palette.ai, 0.45) : "divider",
        boxShadow: speaking
          ? (t) => `0 0 0 3px ${alpha(person.ai ? t.palette.ai : t.palette.primary.main, 0.5)}`
          : "none",
        backgroundImage: person.ai
          ? (t) => `linear-gradient(160deg, ${alpha(t.palette.ai, 0.22)}, transparent 70%)`
          : "none",
      }}
    >
      {video ? (
        <VideoElement track={video.track} muted={person.isLocal} />
      ) : (
        <Stack
          alignItems="center"
          justifyContent="center"
          spacing={2}
          sx={{ height: "100%", p: 3 }}
        >
          <Avatar
            sx={{
              width: 112,
              height: 112,
              fontSize: 40,
              bgcolor: person.ai ? "ai" : "action.selected",
              color: person.ai ? "#fff" : "text.primary",
            }}
          >
            {person.ai ? (
              <AutoAwesomeIcon sx={{ fontSize: 52 }} />
            ) : (
              person.name.trim().slice(0, 2).toUpperCase() || "?"
            )}
          </Avatar>
          {caption && (
            <Typography
              sx={{
                maxWidth: 640,
                textAlign: "center",
                fontSize: { xs: 15, md: 19 },
                lineHeight: 1.5,
              }}
            >
              {caption}
            </Typography>
          )}
        </Stack>
      )}
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ position: "absolute", top: 10, left: 10, right: 10 }}
      >
        <Chip
          size="small"
          icon={<PushPinIcon />}
          label="Pinned"
          sx={{
            fontWeight: 600,
            bgcolor: "primary.main",
            color: "primary.contrastText",
            "& .MuiChip-icon": { color: "primary.contrastText" },
          }}
        />
        <Box sx={{ flex: 1 }} />
        <Button
          size="small"
          onClick={onUnpin}
          startIcon={<PushPinOutlinedIcon />}
          sx={{
            bgcolor: alpha("#000", 0.55),
            color: "#fff",
            "&:hover": { bgcolor: alpha("#000", 0.75) },
          }}
        >
          Unpin
        </Button>
      </Stack>
      <Typography
        variant="caption"
        sx={{
          position: "absolute",
          left: 10,
          bottom: 10,
          px: 1.25,
          py: 0.25,
          borderRadius: 99,
          bgcolor: alpha("#000", 0.6),
          color: "#fff",
          fontWeight: 600,
        }}
      >
        {person.name}
        {person.isLocal ? " (you)" : ""}
        {person.ai ? " · AI" : ""}
      </Typography>
      {speaking && (
        <Box
          sx={{
            position: "absolute",
            right: 12,
            bottom: 10,
            px: 1.25,
            py: 0.75,
            borderRadius: 99,
            display: "flex",
            color: person.ai ? "ai" : "primary.main",
            bgcolor: alpha("#000", 0.6),
          }}
        >
          <Voice size={16} />
        </Box>
      )}
    </Card>
  );
}

/** A short phrase that means "be quiet": "stop", "wait a second", "that's enough". */
const isStopWord = (t: string) =>
  t.trim().split(/\s+/).length <= 6 &&
  /\b(stop|pause|quiet|silence|shut up|hold on|enough|wait|cancel)\b/i.test(t);

/** True when the words heard appear in order inside MetaMate's own last line, so it is its voice, not a person. */
const echoesLine = (heard: string, said: string | undefined) => {
  const norm = (x: string) =>
    x
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");
  const h = norm(heard);
  return !!said && !!h && ` ${norm(said)} `.includes(` ${h} `);
};

/** Someone speaking over MetaMate: a real word or two that MetaMate did not just say itself. */
const isInterruption = (heard: string, said: string | undefined) => {
  if (echoesLine(heard, said)) return false;
  // A cough or a noise becomes one stray word; a person interrupting says a few. Only a clear stop word may be short.
  return (
    meaningfulWords(heard) >= VOICE.bargeInWords ||
    (heard.trim().split(/\s+/).length <= 3 && isStopWord(heard))
  );
};

const FILLERS = new Set([
  "um",
  "uh",
  "uhh",
  "umm",
  "hmm",
  "mm",
  "ah",
  "oh",
  "er",
  "huh",
  "the",
  "a",
  "and",
  "so",
  "like",
]);
const meaningfulWords = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !FILLERS.has(w)).length;
/** Short replies that are real answers on their own. */
const SHORT_REPLIES =
  /^(yes|yeah|yep|no|nope|ok|okay|sure|next|continue|go on|go ahead|thanks|thank you|back|repeat|more|why|how)\b/i;
/** Worth answering: real words, not a murmur, a filler or a stray noise picked up by the mic. */
const isSpeech = (t: string) =>
  meaningfulWords(t) >= 2 || SHORT_REPLIES.test(t.trim()) || isStopWord(t);

/** How long to wait in silence after the last word before MetaMate answers, so it hears the whole thought. */

function MeetingControls({
  micEnabled,
  cameraEnabled,
  peopleOpen,
  transcriptOpen,
  peopleCount,
  onToggleMic,
  onToggleCamera,
  onTogglePeople,
  onToggleTranscript,
  onLeave,
}: {
  micEnabled: boolean;
  cameraEnabled: boolean;
  peopleOpen: boolean;
  transcriptOpen: boolean;
  peopleCount: number;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onTogglePeople: () => void;
  onToggleTranscript: () => void;
  onLeave: () => void;
}) {
  const round = (danger: boolean) => ({
    width: 44,
    height: 44,
    borderRadius: "50%",
    color: danger ? "error.contrastText" : "text.primary",
    bgcolor: danger ? "error.main" : "action.selected",
    "&:hover": { bgcolor: danger ? "error.dark" : "action.focus" },
  });
  // The two panel toggles read as labelled pills: tinted in the brand colour while their panel is open.
  const pill = (on: boolean) => ({
    height: 44,
    px: { xs: 1.25, sm: 2 },
    minWidth: 0,
    borderRadius: 99,
    color: on ? "primary.contrastText" : "text.primary",
    bgcolor: on ? "primary.main" : "action.selected",
    "&:hover": { bgcolor: on ? "primary.light" : "action.focus" },
    "& .MuiButton-startIcon": { mr: { xs: 0, sm: 0.75 } },
  });
  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1}
      sx={{
        px: 1.25,
        py: 0.9,
        borderRadius: 99,
        bgcolor: "surface",
        border: 1,
        borderColor: "divider",
        boxShadow: (t) => `0 10px 30px ${alpha("#000", t.palette.mode === "dark" ? 0.5 : 0.14)}`,
      }}
    >
      <Tooltip title={micEnabled ? "Mute microphone" : "Unmute microphone"}>
        <IconButton
          sx={round(!micEnabled)}
          onClick={onToggleMic}
          aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}
        >
          {micEnabled ? <MicOutlinedIcon /> : <MicOffOutlinedIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={cameraEnabled ? "Turn camera off" : "Turn camera on"}>
        <IconButton
          sx={round(!cameraEnabled)}
          onClick={onToggleCamera}
          aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
        >
          {cameraEnabled ? <VideocamOutlinedIcon /> : <VideocamOffOutlinedIcon />}
        </IconButton>
      </Tooltip>
      <Divider orientation="vertical" flexItem sx={{ my: 0.75 }} />
      <Button
        sx={pill(peopleOpen)}
        startIcon={<GroupsOutlinedIcon />}
        onClick={onTogglePeople}
        aria-label={peopleOpen ? "Hide people" : "Show people"}
        aria-pressed={peopleOpen}
      >
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
          People · {peopleCount}
        </Box>
      </Button>
      <Button
        sx={pill(transcriptOpen)}
        startIcon={<SubtitlesOutlinedIcon />}
        onClick={onToggleTranscript}
        aria-label={transcriptOpen ? "Hide transcript" : "Show transcript"}
        aria-pressed={transcriptOpen}
      >
        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
          Transcript
        </Box>
      </Button>
      <Divider orientation="vertical" flexItem sx={{ my: 0.75 }} />
      <Button
        sx={{ ...round(true), width: "auto", px: 2.25, borderRadius: 99 }}
        startIcon={<CallEndOutlinedIcon />}
        onClick={onLeave}
        aria-label="Leave meeting"
      >
        Leave
      </Button>
    </Stack>
  );
}

interface RoomProps {
  credentials: JoinCredentials;
  demoUrl: string | undefined;
  productName: string;
  onLeave: (endedToken: string | undefined) => void;
}

/** A prospect in the room: MetaMate opens a demo call for them and presents. */
function VisitorMeeting({
  meetingToken,
  callFromForm,
  visitorName,
  ...room
}: RoomProps & { meetingToken: string; callFromForm: string | undefined; visitorName: string }) {
  const agent = useMeetingAgent(meetingToken, visitorName, callFromForm);
  return <ConnectedMeeting {...room} agent={agent} chatName={visitorName} />;
}

/** A teammate who took over the call: the same room, plus MetaMate's private whisper behind the i button. */
function TeammateMeeting({ handoffId, ...room }: RoomProps & { handoffId: string }) {
  const { detail, ...agent } = useHandoffAgent(handoffId);
  return (
    <ConnectedMeeting
      {...room}
      agent={agent}
      chatName={detail?.brief.prospect.name ?? "Prospect"}
      whisper={detail?.whisper ?? []}
    />
  );
}

function ConnectedMeeting({
  credentials,
  demoUrl,
  productName,
  onLeave,
  agent,
  chatName,
  whisper,
}: RoomProps & {
  agent: MeetingAgent;
  /** Who the transcript names for the visitor's own lines. */
  chatName: string;
  /** Present only for a teammate: MetaMate's coaching, opened from the i button. */
  whisper?: HandoffDetail["whisper"];
}) {
  const [whisperAt, setWhisperAt] = useState<HTMLElement | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [videos, setVideos] = useState<VideoTile[]>([]);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [roomPeople, setPeople] = useState<MeetingPerson[]>([]);
  // MetaMate is listed first, marked as an AI.
  const people = useMemo<MeetingPerson[]>(
    () => [{ id: "metamate-ai", name: "MetaMate", isLocal: false, ai: true }, ...roomPeople],
    [roomPeople],
  );
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  // People are shown at first on a wide screen; the transcript only when someone asks for it.
  const [peopleOpen, setPeopleOpen] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width:600px)").matches,
  );
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [liveSpeakers, setLiveSpeakers] = useState<string[]>([]);
  // MetaMate answers in text, so it counts as speaking while it works out a reply and for a few seconds
  // after a new one lands, long enough to read it.
  const [aiRecent, setAiRecent] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const embedUrl = safeHttpUrl(demoUrl);
  const lastAi = [...(agent.state?.events ?? [])].reverse().find((e) => e.type === "agent_said");
  const lastAiId = lastAi?.id;
  const lastAiLength = lastAi?.body.length ?? 0;
  useEffect(() => {
    if (lastAiId === undefined) return;
    setAiRecent(true);
    const timer = setTimeout(
      () => setAiRecent(false),
      Math.min(9000, Math.max(2500, 1500 + lastAiLength * 35)),
    );
    return () => clearTimeout(timer);
  }, [lastAiId, lastAiLength]);
  const agentVoice = useAgentVoice(
    agent.callToken ?? "",
    agent.state?.agent,
    Boolean(agent.callToken) && agent.state?.call.status === "live",
  );
  // The visitor talks to MetaMate with the room's mic button: what they say becomes a message to the presenter.
  const lastSaid = useRef<string | undefined>(undefined);
  lastSaid.current = lastAi?.body;
  const sendToAgent = agent.send;
  const spoken = useRef<{ text: string; timer: number | undefined }>({
    text: "",
    timer: undefined,
  });
  const spokenProduct = agent.state?.product.name ?? "";
  const armTurn = () => {
    window.clearTimeout(spoken.current.timer);
    spoken.current.timer = window.setTimeout(() => {
      const said = spoken.current.text;
      spoken.current.text = "";
      if (said) sendToAgent(fixNames(said, [spokenProduct]));
    }, VOICE.endOfTurnMs);
  };
  useEffect(() => () => window.clearTimeout(spoken.current.timer), []);
  useCallVoice({
    agentLines: [],
    listen: micEnabled && agent.state?.call.status === "live",
    alwaysListen: true,
    agentBusy: agentVoice.playing || agent.busy,
    // Like a person, MetaMate stops as soon as it hears someone start to speak over it, then listens.
    // Its own voice coming back through the speakers is not an interruption.
    onHeard: (t) => {
      if (agentVoice.playing && isInterruption(t, lastSaid.current)) agentVoice.stop();
      // Still talking: hold the answer until they have finished.
      if (spoken.current.text && !echoesLine(t, lastSaid.current)) armTurn();
    },
    onTranscript: (t) => {
      if (isEcho(t, lastSaid.current) || echoesLine(t, lastSaid.current)) return;
      if (agentVoice.playing && !isInterruption(t, lastSaid.current)) return;
      if (!isSpeech(t)) return;
      agentVoice.stop();
      // "Stop" or "wait" only asks it to be quiet; anything more is a question to answer.
      if (isStopWord(t) && !spoken.current.text) return;
      // Phrases said with short pauses between them are one thought: collect them, answer after the silence.
      spoken.current.text = `${spoken.current.text} ${t}`.trim();
      armTurn();
    },
  });
  const [remoteBroken, setRemoteBroken] = useState(false);
  // Where the presenter says the demo is. A product shown through the server browser is a picture; any other
  // product is the page itself, opened at that screen.
  const screen = agent.state?.screen ?? "";
  const remote = !!agent.state?.product.remote && !!agent.callToken && !remoteBroken;
  const frameUrl = (() => {
    if (!embedUrl) return undefined;
    try {
      return screen.startsWith("/") ? new URL(screen, embedUrl).toString() : embedUrl;
    } catch {
      return embedUrl;
    }
  })();

  useEffect(() => {
    let disposed = false;
    const activeRoom = new Room({ adaptiveStream: true, dynacast: true });
    setRoom(activeRoom);
    const syncPeople = () => {
      const local = activeRoom.localParticipant;
      setPeople(
        [
          local,
          ...[...activeRoom.remoteParticipants.values()].filter((p) => !isForeignAgent(p)),
        ].map((participant) => ({
          id: participant.sid || participant.identity,
          name: displayName(participant),
          isLocal: participant === local,
        })),
      );
    };

    activeRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      if (isForeignAgent(participant)) return;
      if (track.kind === Track.Kind.Video && publication.source === Track.Source.Camera) {
        const id = track.sid ?? `${participant.sid}-${track.kind}`;
        setVideos((items) => [
          ...items.filter((item) => item.id !== id),
          {
            id,
            participantId: participant.sid,
            name: displayName(participant),
            track: track as RemoteVideoTrack,
          },
        ]);
      } else if (track.kind === Track.Kind.Audio) {
        const id = track.sid ?? `${participant.sid}-${track.kind}`;
        setAudios((items) => [
          ...items.filter((item) => item.id !== id),
          { id, participantId: participant.sid, track: track as RemoteAudioTrack },
        ]);
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.TrackUnsubscribed, (track, publication) => {
      if (publication.source === Track.Source.Camera) {
        setVideos((items) => items.filter((item) => item.track !== track));
      }
      setAudios((items) => items.filter((item) => item.track !== track));
      syncPeople();
    });
    activeRoom.on(RoomEvent.ActiveSpeakersChanged, (speakers) =>
      setLiveSpeakers(speakers.map((p) => p.sid || p.identity)),
    );
    activeRoom.on(RoomEvent.ParticipantConnected, syncPeople);
    activeRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
      setVideos((items) => items.filter((item) => item.participantId !== participant.sid));
      setAudios((items) => items.filter((item) => item.participantId !== participant.sid));
      syncPeople();
    });
    activeRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
      if (
        publication.source === Track.Source.Camera &&
        publication.track instanceof LocalVideoTrack
      ) {
        const track = publication.track;
        const id = track.sid ?? `${activeRoom.localParticipant.sid}-camera`;
        setVideos((items) => [
          ...items.filter((item) => item.id !== id),
          {
            id,
            participantId: activeRoom.localParticipant.sid,
            name: activeRoom.localParticipant.name || "You",
            track,
          },
        ]);
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
      if (publication.source === Track.Source.Camera) {
        setVideos((items) => items.filter((item) => item.track !== publication.track));
      }
      syncPeople();
    });
    activeRoom.on(RoomEvent.Disconnected, () => {
      if (!disposed) {
        setConnected(false);
        setError("The meeting connection was closed.");
      }
    });

    void (async () => {
      try {
        await activeRoom.connect(credentials.serverUrl, credentials.token);
        if (disposed) return;
        syncPeople();
        setConnected(true);
        try {
          await activeRoom.localParticipant.enableCameraAndMicrophone();
        } catch {
          if (!disposed) {
            setMicEnabled(false);
            setCameraEnabled(false);
          }
        }
      } catch {
        if (!disposed)
          setError("Could not connect to the meeting. Check your connection and try again.");
      }
    })();

    return () => {
      disposed = true;
      void activeRoom.disconnect();
    };
  }, [credentials]);

  const toggleMic = async () => {
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micEnabled);
      setMicEnabled(!micEnabled);
    } catch {
      setError("Could not change microphone settings. Check your browser permissions.");
    }
  };
  const toggleCamera = async () => {
    if (!room) return;
    try {
      await room.localParticipant.setCameraEnabled(!cameraEnabled);
      setCameraEnabled(!cameraEnabled);
    } catch {
      setError("Could not change camera settings. Check your browser permissions.");
    }
  };

  if (!connected && !error) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center" }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!connected) {
    return (
      <Stack spacing={2} alignItems="center" justifyContent="center" sx={{ flex: 1, minHeight: 0 }}>
        <Alert severity="error">{error}</Alert>
        <Button onClick={() => onLeave(agent.callToken)}>Return to meeting details</Button>
      </Stack>
    );
  }

  // A pinned person takes the main screen; the shared screen and everyone else move to the strip.
  const speakingIds = new Set<string>(liveSpeakers);
  if (agent.busy || aiRecent) speakingIds.add("metamate-ai");
  const speakers = people.filter((person) => speakingIds.has(person.id));
  const mainPerson = people.find((person) => person.id === pinnedId);
  const lastAiLine = lastAi?.body;
  const railOpen = peopleOpen || transcriptOpen;
  const sideOpen = railOpen || !!mainPerson;
  const host = frameUrl ? frameUrl.replace(/^https?:\/\//, "") : "";
  const clock = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  const side = (
    <Stack spacing={1} sx={{ height: "100%", minHeight: 0 }}>
      {(peopleOpen || !!mainPerson) && (
        <Card
          sx={{
            p: 1.25,
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            // Alone in the column it takes the whole height; next to the transcript it stays compact.
            flex: transcriptOpen ? "0 0 auto" : 1,
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ mb: 1, px: 0.25 }}
          >
            <Typography variant="subtitle2">
              {mainPerson ? "Also in the call" : `People · ${people.length}`}
            </Typography>
            {!mainPerson && (
              <IconButton
                size="small"
                aria-label="Hide people"
                onClick={() => setPeopleOpen(false)}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>
          <ParticipantGrid
            people={people}
            videos={videos}
            speakingIds={speakingIds}
            fill={!transcriptOpen}
            pinnedId={pinnedId}
            onPin={setPinnedId}
          />
        </Card>
      )}
      {transcriptOpen && (
        <Card sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
          <AgentChat
            agent={agent}
            visitorName={chatName}
            onClose={() => setTranscriptOpen(false)}
          />
        </Card>
      )}
    </Stack>
  );

  return (
    <Box
      sx={{
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        gap: 1.25,
        overflow: "hidden",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ flexShrink: 0, minHeight: 36, px: 0.5 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0 }}>
          <Box sx={{ position: "relative", width: 10, height: 10, flexShrink: 0 }}>
            <Box
              sx={{
                ...PULSE,
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                bgcolor: "error.main",
                animation: "mmPulse 1.6s ease-out infinite",
              }}
            />
            <Box
              sx={{ position: "absolute", inset: 0, borderRadius: "50%", bgcolor: "error.main" }}
            />
          </Box>
          <Typography variant="subtitle1" noWrap sx={{ fontWeight: 650 }}>
            {productName}
          </Typography>
          <Chip
            size="small"
            label="Live demo"
            sx={{ bgcolor: "action.selected", fontWeight: 600 }}
          />
          {agent.state?.handoff?.status === "booked" && agent.state.handoff.name && (
            <Chip
              size="small"
              color="info"
              variant="outlined"
              label={`Scheduled with ${agent.state.handoff.name}`}
              sx={{ fontWeight: 600 }}
            />
          )}
        </Stack>
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: "text.secondary" }}>
            <TimerOutlinedIcon sx={{ fontSize: 16 }} />
            <Typography variant="caption" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {clock}
            </Typography>
          </Stack>
          <Typography variant="caption" sx={{ display: { xs: "none", sm: "block" } }}>
            {people.length} in the call
          </Typography>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="warning" sx={{ flexShrink: 0 }}>
          {error}
        </Alert>
      )}

      {agent.state?.handoff?.status === "invited" && (
        <Alert severity="info" sx={{ flexShrink: 0 }}>
          MetaMate is calling <b>{agent.state.handoff.name ?? "a teammate"}</b>
          {agent.state.handoff.role ? ` (${agent.state.handoff.role})` : ""} to join.{" "}
          {agent.state.handoff.secondsLeft !== null
            ? `Waiting up to ${agent.state.handoff.secondsLeft}s.`
            : ""}
          <LinearProgress sx={{ mt: 1 }} />
        </Alert>
      )}
      {agent.state?.handoff?.status === "joined" && (
        <Alert severity="success" sx={{ flexShrink: 0 }}>
          <b>{agent.state.handoff.name ?? "A teammate"}</b>
          {agent.state.handoff.role ? ` (${agent.state.handoff.role})` : ""} joined the call.
        </Alert>
      )}
      {agent.state?.handoff?.status === "booked" && (
        <Alert severity="info" sx={{ flexShrink: 0 }}>
          Follow-up scheduled
          {agent.state.handoff.name ? (
            <>
              {" "}
              with <b>{agent.state.handoff.name}</b>
            </>
          ) : (
            ""
          )}
          {agent.state.handoff.role ? ` (${agent.state.handoff.role})` : ""}:{" "}
          {dateTime(agent.state.handoff.slot)}.
        </Alert>
      )}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gap: 1.25,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: sideOpen ? "minmax(0, 1fr) 320px" : "minmax(0, 1fr)",
            lg: sideOpen ? "minmax(0, 1fr) 360px" : "minmax(0, 1fr)",
          },
          gridTemplateRows: "minmax(0, 1fr)",
        }}
      >
        {mainPerson ? (
          <PersonStage
            person={mainPerson}
            video={videos.find((item) => item.participantId === mainPerson.id)}
            speaking={speakingIds.has(mainPerson.id)}
            caption={mainPerson.ai ? lastAiLine : undefined}
            onUnpin={() => setPinnedId(null)}
          />
        ) : (
          <Card
            sx={{
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              borderRadius: 3,
              borderColor: (t) => alpha(t.palette.ai, 0.45),
              boxShadow: (t) =>
                `0 0 0 1px ${alpha(t.palette.ai, 0.12)}, 0 18px 50px ${alpha("#000", t.palette.mode === "dark" ? 0.45 : 0.12)}`,
            }}
          >
            <Stack
              direction="row"
              alignItems="center"
              spacing={1.25}
              sx={{
                flexShrink: 0,
                height: 44,
                px: 1.5,
                bgcolor: "surface",
                borderBottom: 1,
                borderColor: "divider",
              }}
            >
              <Chip
                size="small"
                icon={<PresentToAllOutlinedIcon />}
                label="MetaMate is presenting"
                sx={{
                  fontWeight: 600,
                  color: "#fff",
                  bgcolor: "ai",
                  "& .MuiChip-icon": { color: "#fff" },
                }}
              />
              {host && (
                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={0.75}
                  sx={{
                    minWidth: 0,
                    flex: 1,
                    maxWidth: 420,
                    px: 1.25,
                    py: 0.4,
                    borderRadius: 99,
                    bgcolor: "elevated",
                    border: 1,
                    borderColor: "divider",
                    color: "text.secondary",
                  }}
                >
                  <LockOutlinedIcon sx={{ fontSize: 13 }} />
                  <Typography variant="caption" noWrap>
                    {host}
                  </Typography>
                </Stack>
              )}
              <Box sx={{ flex: 1 }} />
              {whisper ? (
                <>
                  <Tooltip title="Whisper: private tips only you can see">
                    <IconButton
                      size="small"
                      aria-label="Open whisper"
                      aria-haspopup="dialog"
                      onClick={(e) => setWhisperAt(e.currentTarget)}
                      sx={{ color: "violet" }}
                    >
                      <Badge color="secondary" variant="dot" invisible={whisper.length === 0}>
                        <InfoOutlinedIcon fontSize="small" />
                      </Badge>
                    </IconButton>
                  </Tooltip>
                  <Popover
                    open={!!whisperAt}
                    anchorEl={whisperAt}
                    onClose={() => setWhisperAt(null)}
                    anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                    transformOrigin={{ vertical: "top", horizontal: "right" }}
                    slotProps={{
                      paper: { sx: { p: 2.5, width: "min(92vw, 360px)", maxHeight: "70vh" } },
                    }}
                  >
                    <WhisperPanel items={whisper} />
                  </Popover>
                </>
              ) : (
                <Tooltip title="The product site must allow embedding in its Content-Security-Policy or X-Frame-Options.">
                  <IconButton size="small" aria-label="Iframe embedding requirements">
                    <InfoOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                position: "relative",
                bgcolor: "background.default",
                backgroundImage: (t) =>
                  `radial-gradient(${alpha(t.palette.text.primary, 0.07)} 1px, transparent 1px)`,
                backgroundSize: "18px 18px",
              }}
            >
              {speakers.length > 0 && (
                // Who is talking right now, visible even when the people panel is closed.
                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={1}
                  aria-live="polite"
                  sx={{
                    position: "absolute",
                    left: 12,
                    bottom: 12,
                    zIndex: 1,
                    px: 1.5,
                    py: 0.75,
                    borderRadius: 99,
                    color: speakers.some((p) => !p.ai) ? "primary.main" : "ai",
                    bgcolor: alpha("#000", 0.68),
                    backdropFilter: "blur(6px)",
                  }}
                >
                  <Voice size={16} />
                  <Typography variant="caption" sx={{ color: "#fff", fontWeight: 600 }}>
                    {speakers.map((p) => (p.isLocal ? "You" : p.name)).join(", ")}{" "}
                    {speakers.length > 1 ? "are" : "is"} speaking
                  </Typography>
                </Stack>
              )}
              {remote && agent.callToken ? (
                <RemoteImage
                  token={agent.callToken}
                  screen={screen}
                  point={agent.state?.pointer?.label ?? ""}
                  height="100%"
                  onBroken={() => setRemoteBroken(true)}
                />
              ) : frameUrl ? (
                <Box
                  component="iframe"
                  key={frameUrl}
                  src={frameUrl}
                  title={`${productName} product demo`}
                  allow="autoplay; clipboard-write; fullscreen"
                  loading="eager"
                  referrerPolicy="no-referrer"
                  sandbox="allow-forms allow-popups allow-scripts allow-same-origin"
                  sx={{
                    display: "block",
                    width: "100%",
                    height: "100%",
                    border: 0,
                    bgcolor: "#fff",
                  }}
                />
              ) : (
                <Box sx={{ height: "100%", display: "grid", placeItems: "center", p: 2 }}>
                  <Typography color="text.secondary">
                    No embeddable product URL is configured.
                  </Typography>
                </Box>
              )}
            </Box>
          </Card>
        )}

        {sideOpen && <Box sx={{ display: { xs: "none", sm: "block" }, minHeight: 0 }}>{side}</Box>}
      </Box>

      <Box sx={{ flexShrink: 0, display: "flex", justifyContent: "center", pb: 0.5 }}>
        <MeetingControls
          micEnabled={micEnabled}
          cameraEnabled={cameraEnabled}
          peopleOpen={peopleOpen}
          transcriptOpen={transcriptOpen}
          peopleCount={people.length}
          onToggleMic={() => void toggleMic()}
          onToggleCamera={() => void toggleCamera()}
          onTogglePeople={() => setPeopleOpen((v) => !v)}
          onToggleTranscript={() => setTranscriptOpen((v) => !v)}
          onLeave={() => {
            agent.leave();
            onLeave(agent.callToken);
          }}
        />
      </Box>

      <Drawer
        anchor="right"
        open={railOpen}
        onClose={() => {
          setPeopleOpen(false);
          setTranscriptOpen(false);
        }}
        sx={{
          display: { xs: "block", sm: "none" },
          "& .MuiDrawer-paper": {
            width: "min(90vw, 380px)",
            height: "100dvh",
            boxSizing: "border-box",
            p: 1.5,
            bgcolor: "background.default",
          },
        }}
      >
        {side}
      </Drawer>

      {audios.map((item) => (
        <AudioElement key={item.id} track={item.track} />
      ))}
    </Box>
  );
}
