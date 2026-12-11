import { useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { keyframes, useTheme } from "@mui/material/styles";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CallEndIcon from "@mui/icons-material/CallEnd";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import GraphicEqIcon from "@mui/icons-material/GraphicEq";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import ScreenShareOutlinedIcon from "@mui/icons-material/ScreenShareOutlined";
import SendIcon from "@mui/icons-material/Send";
import ThumbDownAltOutlinedIcon from "@mui/icons-material/ThumbDownAltOutlined";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import { clock, dateTime, initials, SCREEN_LABEL } from "@/lib/format";
import type { DemoState } from "@/lib/types";
import { useAgentVoice } from "@/hooks/use-agent-media";
import { ChatLog } from "../ChatLog";
import { ProductWindow } from "../ScreenRenderer";
import { Logo } from "../ui";
import { fixNames, isEcho, useCallVoice } from "./useCallVoice";

const ring = keyframes`0%{box-shadow:0 0 0 0 var(--ring)}70%{box-shadow:0 0 0 10px transparent}100%{box-shadow:0 0 0 0 transparent}`;
const dots = keyframes`0%,80%,100%{opacity:.25}40%{opacity:1}`;

type Who = "ai" | "human" | "prospect";
type Panel = "chat" | "people" | null;

interface Person {
  key: string;
  who: Who;
  name: string;
  sub: string;
  /** Not in the call yet: shown as ringing. */
  calling?: boolean;
  micOn: boolean;
  speaking: boolean;
  thinking?: boolean;
}

/* ------------------------------------------------------------------------ tiles */
function Avatar({ who, name, size }: { who: Who; name: string; size: number }) {
  const t = useTheme().palette;
  const bg = who === "ai" ? t.ai : who === "human" ? t.human : t.action.selected;
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        bgcolor: bg,
        color: who === "ai" ? "#fff" : who === "human" ? "primary.contrastText" : "text.primary",
        fontWeight: 700,
        fontSize: size * 0.36,
      }}
    >
      {who === "ai" ? (
        <AutoAwesomeIcon sx={{ fontSize: size * 0.5 }} />
      ) : (
        initials(name.replace(/\s*\(You\)$/, "")) || <PersonRoundedIcon />
      )}
    </Box>
  );
}

function Tile({ p }: { p: Person }) {
  const t = useTheme().palette;
  const color = p.who === "ai" ? t.ai : p.who === "human" ? t.human : t.text.secondary;
  return (
    <Box
      sx={{
        "--ring": `${color}99`,
        position: "relative",
        flex: "1 1 0",
        minWidth: 150,
        height: 112,
        borderRadius: 1.5,
        bgcolor: "elevated",
        display: "grid",
        placeItems: "center",
        border: `2px solid ${p.speaking ? color : t.divider}`,
        animation: p.speaking ? `${ring} 1.4s ease-out infinite` : "none",
        opacity: p.calling ? 0.75 : 1,
        transition: "border-color .2s",
      }}
    >
      <Avatar who={p.who} name={p.name} size={52} />
      {p.calling && (
        <Typography
          variant="caption"
          sx={{ position: "absolute", top: 8, left: 10, color: "text.primary" }}
        >
          Calling…
        </Typography>
      )}
      {p.who === "ai" && (
        <Chip
          size="small"
          label="AI"
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            height: 20,
            bgcolor: `${t.ai}33`,
            color: "aiText",
            fontWeight: 700,
          }}
        />
      )}
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        sx={{ position: "absolute", left: 8, right: 8, bottom: 6, minWidth: 0 }}
      >
        <Typography variant="body2" noWrap sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>
          {p.name}
        </Typography>
        {p.thinking ? (
          <Stack direction="row" spacing={0.3} aria-label="Thinking">
            {[0, 1, 2].map((i) => (
              <Box
                key={i}
                sx={{
                  width: 5,
                  height: 5,
                  borderRadius: "50%",
                  bgcolor: "text.primary",
                  animation: `${dots} 1.1s ${i * 0.18}s infinite`,
                }}
              />
            ))}
          </Stack>
        ) : p.speaking ? (
          <GraphicEqIcon sx={{ fontSize: 16, color }} />
        ) : p.micOn ? (
          <MicIcon sx={{ fontSize: 16, color: "text.secondary" }} />
        ) : (
          <MicOffIcon sx={{ fontSize: 16, color: "error.main" }} />
        )}
      </Stack>
    </Box>
  );
}

/* ------------------------------------------------------------------------ control bar */
function Control({
  label,
  on = true,
  danger,
  badge,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  danger?: boolean;
  badge?: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip title={label}>
      <IconButton
        aria-label={label}
        aria-pressed={on}
        onClick={onClick}
        sx={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          bgcolor: danger ? "error.main" : on ? "action.selected" : "transparent",
          color: danger ? "#fff" : on ? "text.primary" : "error.main",
          border: (t) => `1px solid ${danger ? "transparent" : t.palette.divider}`,
          "&:hover": { bgcolor: danger ? "error.dark" : "action.focus" },
        }}
      >
        <Badge color="primary" badgeContent={badge ?? 0} invisible={!badge}>
          {children}
        </Badge>
      </IconButton>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------------ the room */
interface Props {
  s: DemoState;
  elapsed: number;
  busy: boolean;
  onSend: (text: string) => void;
  onEnd: (rating?: 1 | -1) => void;
  ending: boolean;
  setEnding: (v: boolean) => void;
  endPending: boolean;
  token: string;
}

function Room({ s, elapsed, busy, onSend, onEnd, ending, setEnding, endPending, token }: Props) {
  const theme = useTheme();
  const [panel, setPanel] = useState<Panel>("chat");
  const [text, setText] = useState("");
  const h = s.handoff;

  const agentLines = useMemo(
    () => s.events.filter((e) => e.type === "agent_said").map((e) => ({ id: e.id, text: e.body })),
    [s.events],
  );
  // One voice at a time: the server voice when it is set up, otherwise the browser reads each line.
  const serverVoice = useAgentVoice(token, s.agent, s.call.status === "live" && !!s.agent?.tts);
  const voice = useCallVoice({
    agentLines: s.agent?.tts ? [] : agentLines,
    onTranscript: (t) => {
      if (!isEcho(t, agentLines[agentLines.length - 1]?.text)) onSend(fixNames(t, [s.product.name]));
    },
    agentBusy: serverVoice.playing || !!s.agent?.speaking,
  });

  const first = s.call.prospectName.split(" ")[0] ?? s.call.prospectName;
  const people: Person[] = [
    {
      key: "ai",
      who: "ai",
      name: "MetaMate",
      sub: "AI assistant · presenting",
      micOn: true,
      speaking: Boolean(s.agent?.speaking || voice.agentSpeaking),
      thinking: busy,
    },
    {
      key: "you",
      who: "prospect",
      name: `${first} (You)`,
      sub: "Requested the demo",
      micOn: voice.micOn,
      speaking: voice.micOn && voice.heard !== "",
    },
  ];
  if (h && (h.status === "invited" || h.status === "joined")) {
    people.push({
      key: "mate",
      who: "human",
      name: h.name ?? "Teammate",
      sub: h.role ?? "Teammate",
      micOn: true,
      speaking: false,
      ...(h.status === "invited" ? { calling: true } : {}),
    });
  }
  const inCall = people.filter((p) => !p.calling).length;

  const submit = (t: string) => {
    if (!t.trim() || busy) return;
    onSend(t.trim());
    setText("");
  };
  const suggestions = (
    s.product.url
      ? [
          ...s.screens.slice(1, 3).map((x) => `Show me ${x.label}`),
          "What does it cost for 25 users?",
          "Do you have a mobile app?",
        ]
      : [
          "Show me reminders",
          "How do I assign a delivery?",
          "What does it cost for 25 users?",
          "Do you have WhatsApp alerts?",
        ]
  ).slice(0, 4);

  const togglePanel = (p: Exclude<Panel, null>) => setPanel((cur) => (cur === p ? null : p));

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        color: "text.primary",
        display: "flex",
        flexDirection: "column",
        pb: 11,
      }}
    >
      {/* top bar */}
      <Stack
        direction="row"
        alignItems="center"
        spacing={2}
        sx={{ px: { xs: 1.5, md: 3 }, py: 1.25, borderBottom: 1, borderColor: "divider" }}
      >
        <Logo size={26} />
        <Typography
          noWrap
          sx={{ flex: 1, minWidth: 0, fontWeight: 600, display: { xs: "none", sm: "block" } }}
        >
          {s.product.name} demo · {s.entity.name}
        </Typography>
        <Box sx={{ flex: { xs: 1, sm: 0 } }} />
        <Chip
          size="small"
          icon={<LockOutlinedIcon />}
          label="AI-assisted · saved for the team"
          variant="outlined"
          sx={{ display: { xs: "none", md: "inline-flex" } }}
        />
        <Chip
          size="small"
          color="primary"
          label={
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Box
                sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: "primary.contrastText" }}
              />
              <span>Live</span>
            </Stack>
          }
        />
        <Typography
          sx={{ fontVariantNumeric: "tabular-nums", minWidth: 48 }}
          color="text.secondary"
        >
          {clock(elapsed)}
        </Typography>
      </Stack>

      {/* handoff status, like a Teams call notification */}
      {h?.status === "invited" && (
        <Alert
          severity="info"
          icon={<PersonRoundedIcon />}
          sx={{ mx: { xs: 1.5, md: 3 }, mt: 1.5 }}
        >
          MetaMate is calling <b>{h.name}</b>
          {h.role ? ` (${h.role})` : ""} to join.{" "}
          {h.secondsLeft !== null ? `Waiting up to ${h.secondsLeft}s.` : ""}
          <LinearProgress sx={{ mt: 1 }} />
        </Alert>
      )}
      {h?.status === "joined" && (
        <Alert
          severity="success"
          icon={<PersonRoundedIcon />}
          sx={{ mx: { xs: 1.5, md: 3 }, mt: 1.5 }}
        >
          <b>{h.name}</b>
          {h.role ? ` (${h.role})` : ""} joined the call. They can see what you have covered so far.
        </Alert>
      )}
      {h?.status === "booked" && (
        <Alert severity="info" sx={{ mx: { xs: 1.5, md: 3 }, mt: 1.5 }}>
          Follow-up booked{h.name ? ` with ${h.name}` : ""}
          {h.role ? ` (${h.role})` : ""}: {dateTime(h.slot)}.
        </Alert>
      )}

      {/* stage and side panel */}
      <Box
        sx={{
          flex: 1,
          display: "grid",
          gap: 2,
          p: { xs: 1.5, md: 3 },
          gridTemplateColumns: { xs: "1fr", lg: panel ? "minmax(0,1fr) 380px" : "minmax(0,1fr)" },
          alignItems: "start",
        }}
      >
        <Stack spacing={1.5} sx={{ minWidth: 0 }}>
          {/* shared screen */}
          <Box
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: 1.5,
              overflow: "hidden",
              bgcolor: "background.paper",
            }}
          >
            <Stack
              direction="row"
              alignItems="center"
              spacing={1}
              sx={{
                px: 1.5,
                py: 0.75,
                borderBottom: 1,
                borderColor: "divider",
                bgcolor: `${theme.palette.ai}1f`,
              }}
            >
              <ScreenShareOutlinedIcon sx={{ fontSize: 18, color: "aiText" }} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: "aiText" }}>
                MetaMate is presenting
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                noWrap
                sx={{ flex: 1, minWidth: 0 }}
              >
                · {s.product.name}
              </Typography>
            </Stack>
            {s.screens.length > 0 && (
              <Stack
                direction="row"
                spacing={0.75}
                aria-label="Pages MetaMate can show"
                sx={{
                  px: 1.5,
                  py: 0.75,
                  overflowX: "auto",
                  borderBottom: 1,
                  borderColor: "divider",
                  "& > *": { flexShrink: 0 },
                }}
              >
                {s.screens.map((x) => (
                  <Chip
                    key={x.key}
                    size="small"
                    variant={x.key === s.screen ? "filled" : "outlined"}
                    color={x.key === s.screen ? "primary" : "default"}
                    label={SCREEN_LABEL[x.key] ?? x.label}
                  />
                ))}
              </Stack>
            )}
            <ProductWindow
              screen={s.screen}
              url={s.product.url}
              remoteToken={s.product.remote || s.agent?.hasFrame ? token : undefined}
              height="max(300px, calc(100vh - 480px))"
            />
          </Box>

          {/* participants */}
          <Stack
            direction="row"
            spacing={1.5}
            sx={{ overflowX: "auto", pb: 0.5 }}
            aria-label="Participants"
          >
            {people.map((p) => (
              <Tile key={p.key} p={p} />
            ))}
          </Stack>
        </Stack>

        {panel && (
          <Box
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: 1.5,
              bgcolor: "background.paper",
              display: "flex",
              flexDirection: "column",
              height: { xs: "auto", lg: "calc(100vh - 150px)" },
              minHeight: 440,
              position: { lg: "sticky" },
              top: { lg: 16 },
            }}
          >
            <Stack direction="row" sx={{ borderBottom: 1, borderColor: "divider" }}>
              {(["chat", "people"] as const).map((k) => (
                <Button
                  key={k}
                  onClick={() => setPanel(k)}
                  sx={{
                    flex: 1,
                    borderRadius: 0,
                    py: 1.25,
                    color: panel === k ? "text.primary" : "text.secondary",
                    borderBottom: 2,
                    borderColor: panel === k ? "primary.main" : "transparent",
                  }}
                >
                  {k === "chat" ? "Chat" : `People (${inCall})`}
                </Button>
              ))}
            </Stack>

            {panel === "chat" ? (
              <Stack sx={{ p: 1.5, flex: 1, minHeight: 0 }}>
                <Box sx={{ flex: 1, minHeight: 0, display: "flex" }}>
                  <ChatLog events={s.events} me="prospect" height="100%" />
                </Box>
                {s.offer && h?.status !== "invited" && (
                  <Box
                    sx={{
                      mt: 1.5,
                      p: 1.25,
                      borderRadius: 1.5,
                      border: 1,
                      borderColor: "human",
                      bgcolor: `${theme.palette.human}14`,
                    }}
                  >
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      MetaMate would like to add a teammate to this call.
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ "& .MuiButton-root": { flex: 1 } }}>
                      <Button
                        variant="contained"
                        size="small"
                        onClick={() => submit("Yes, please")}
                        disabled={busy}
                      >
                        Add them
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => submit("No, not now")}
                        disabled={busy}
                      >
                        Not now
                      </Button>
                    </Stack>
                  </Box>
                )}
                <Box
                  sx={{
                    mt: 1.5,
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 0.75,
                  }}
                >
                  {suggestions.map((x) => (
                    <Chip
                      key={x}
                      size="small"
                      variant="outlined"
                      clickable
                      label={x}
                      onClick={() => submit(x)}
                      disabled={busy}
                      sx={{
                        width: "100%",
                        height: 30,
                        justifyContent: "center",
                        "& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" },
                      }}
                    />
                  ))}
                </Box>
                {voice.micOn && (
                  <Typography
                    variant="caption"
                    sx={{ mt: 1, color: "primary.main" }}
                    aria-live="polite"
                  >
                    <MicIcon sx={{ fontSize: 13, verticalAlign: "-2px", mr: 0.5 }} />
                    {s.agent?.speaking || voice.agentSpeaking
                      ? "MetaMate is speaking…"
                      : voice.heard
                        ? `Hearing: ${voice.heard}`
                        : "Listening…"}
                  </Typography>
                )}
                {voice.micError && (
                  <Typography variant="caption" color="error" sx={{ mt: 1 }} role="alert">
                    {voice.micError}
                  </Typography>
                )}
                <Box
                  component="form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit(text);
                  }}
                  sx={{ mt: 1.25 }}
                >
                  <TextField
                    placeholder="Type a message to MetaMate"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    slotProps={{
                      htmlInput: { maxLength: 500, "aria-label": "Your message" },
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              type="submit"
                              aria-label="Send"
                              disabled={!text.trim() || busy}
                            >
                              <SendIcon />
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                </Box>
              </Stack>
            ) : (
              <Stack spacing={1} sx={{ p: 2, overflowY: "auto" }}>
                <Typography variant="overline" color="text.secondary">
                  In this call ({inCall})
                </Typography>
                {people
                  .filter((p) => !p.calling)
                  .map((p) => (
                    <PersonRow key={p.key} p={p} />
                  ))}
                {people.some((p) => p.calling) && (
                  <>
                    <Typography variant="overline" color="text.secondary" sx={{ pt: 1 }}>
                      Calling
                    </Typography>
                    {people
                      .filter((p) => p.calling)
                      .map((p) => (
                        <PersonRow key={p.key} p={p} />
                      ))}
                  </>
                )}
                <Typography variant="caption" sx={{ pt: 1.5 }}>
                  {s.call.mode === "team"
                    ? "MetaMate can add a teammate when a person should answer, like pricing or security."
                    : "A teammate will follow up by email on anything MetaMate cannot answer."}
                </Typography>
              </Stack>
            )}
          </Box>
        )}
      </Box>

      {/* control bar */}
      <Stack
        direction="row"
        spacing={1.25}
        alignItems="center"
        sx={{
          position: "fixed",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          px: 1.5,
          py: 1,
          borderRadius: 99,
          bgcolor: "elevated",
          border: 1,
          borderColor: "divider",
          boxShadow: "0 8px 30px rgba(0,0,0,.18)",
          zIndex: 5,
        }}
      >
        <Control
          label={
            voice.micOn
              ? "Mute your microphone"
              : voice.canListen
                ? "Unmute your microphone"
                : "Microphone not supported here"
          }
          on={voice.micOn}
          onClick={voice.toggleMic}
        >
          {voice.micOn ? <MicIcon /> : <MicOffIcon />}
        </Control>
        <Control
          label={voice.speakerOn ? "Mute MetaMate's voice" : "Hear MetaMate's voice"}
          on={voice.speakerOn}
          onClick={voice.toggleSpeaker}
        >
          {voice.speakerOn ? <VolumeUpIcon /> : <VolumeOffIcon />}
        </Control>
        <Control label="Chat" on={panel === "chat"} onClick={() => togglePanel("chat")}>
          <ChatBubbleOutlineIcon />
        </Control>
        <Control
          label="People"
          on={panel === "people"}
          badge={h?.status === "invited" ? 1 : 0}
          onClick={() => togglePanel("people")}
        >
          <PeopleAltOutlinedIcon />
        </Control>
        <Tooltip title="Leave the call">
          <Button
            variant="contained"
            color="error"
            startIcon={<CallEndIcon />}
            onClick={() => setEnding(true)}
            sx={{ borderRadius: 99, height: 48, px: 2.5 }}
          >
            Leave
          </Button>
        </Tooltip>
      </Stack>

      <Dialog open={ending} onClose={() => setEnding(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Leave the demo?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            How was it? Your answer helps the team improve.
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<ThumbUpAltOutlinedIcon />}
              onClick={() => onEnd(1)}
              disabled={endPending}
            >
              Helpful
            </Button>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<ThumbDownAltOutlinedIcon />}
              onClick={() => onEnd(-1)}
              disabled={endPending}
            >
              Not really
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="text" onClick={() => setEnding(false)}>
            Stay in the call
          </Button>
          <Button
            variant="text"
            color="error"
            onClick={() => onEnd(undefined)}
            disabled={endPending}
          >
            Leave without rating
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function PersonRow({ p }: { p: Person }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ py: 0.5 }}>
      <Avatar who={p.who} name={p.name} size={36} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
          {p.name}
        </Typography>
        <Typography variant="caption" noWrap display="block">
          {p.sub}
        </Typography>
      </Box>
      {p.calling ? (
        <Typography variant="caption">Ringing…</Typography>
      ) : p.micOn ? (
        <MicIcon sx={{ fontSize: 18, color: "text.secondary" }} />
      ) : (
        <MicOffIcon sx={{ fontSize: 18, color: "error.main" }} />
      )}
    </Stack>
  );
}

/** The call room follows the app's theme, light or dark, like every other screen. */
export function CallRoom(props: Props) {
  return <Room {...props} />;
}
