import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, IconButton, Stack, TextField, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage, POLL_MS } from "@/lib/api";
import type { DemoState, HandoffDetail } from "@/lib/types";

/** The parts of a demo call the meeting room shows. A full DemoState fits, and so does a teammate's handoff. */
export type MeetingAgentState = Pick<DemoState, "events" | "screen" | "agent" | "pointer"> & {
  call: Pick<DemoState["call"], "status">;
  product: Pick<DemoState["product"], "name" | "remote">;
  handoff?: DemoState["handoff"];
};

export interface MeetingAgent {
  /** The demo call the presenter runs. Undefined until it has opened. */
  state: MeetingAgentState | undefined;
  /** The demo token, used to fetch the signed-in picture of the product. */
  callToken: string | undefined;
  busy: boolean;
  error: string | null;
  send: (text: string) => void;
  leave: () => void;
}

/**
 * Brings MetaMate into a meeting room: opens the AI presenter's demo call for this meeting, keeps its
 * conversation and shared screen up to date, and lets the visitor talk to it. The meeting room keeps
 * the video; this adds the presenter. If the presenter cannot start, the room still works without it.
 */
export function useMeetingAgent(
  meetingToken: string,
  name: string,
  existingCall?: string,
): MeetingAgent {
  const qc = useQueryClient();
  const [callToken, setCallToken] = useState<string | undefined>(existingCall);
  const [failure, setFailure] = useState<string | null>(null);
  const started = useRef(false);

  const open = useMutation({
    // A visitor who filled in the demo form already has a request (name, email, goal): start that one.
    // Joining the room is the acceptance of the AI notice the form shows. Anyone else gets a fresh call.
    mutationFn: async () =>
      existingCall
        ? api
          .post(`/demo/${existingCall}/start`, { aiNoticeAccepted: true })
          .then(() => ({ token: existingCall }))
        : api.post<{ token: string }>(`/demo/meeting/${meetingToken}`, { name }),
    onSuccess: (r) => setCallToken(r.token),
    onError: (e) => setFailure(errorMessage(e)),
  });
  useEffect(() => {
    // Once per visit, even if React runs effects twice in development.
    if (started.current) return;
    started.current = true;
    open.mutate();
  }, [open]);

  const key = ["meeting-agent", callToken];
  const state = useQuery({
    queryKey: key,
    queryFn: () => api.get<DemoState>(`/demo/${callToken}`),
    enabled: !!callToken,
    refetchInterval: POLL_MS,
  });
  const say = useMutation({
    mutationFn: (text: string) => api.post<DemoState>(`/demo/${callToken}/message`, { text }),
    onSuccess: (s) => qc.setQueryData(key, s),
    onError: (e) => setFailure(errorMessage(e)),
  });

  const leave = useCallback(() => {
    // Best effort: a failed hang-up must never stop the visitor from leaving.
    if (callToken) void api.post(`/demo/${callToken}/end`, {}).catch(() => undefined);
  }, [callToken]);

  return {
    state: state.data,
    callToken,
    busy: say.isPending,
    error: failure ?? (state.isError ? errorMessage(state.error) : null),
    send: (text) => {
      setFailure(null);
      if (text.trim() && !say.isPending && callToken) say.mutate(text.trim());
    },
    leave,
  };
}

/**
 * The same room seen by a teammate who took over from MetaMate: the call comes from their handoff, what
 * they say or type goes to the prospect as their own words, and leaving hands the call back to MetaMate.
 * It never opens a demo call of its own.
 */
export function useHandoffAgent(handoffId: string): MeetingAgent & { detail: HandoffDetail | undefined } {
  const qc = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const key = ["handoff", handoffId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<HandoffDetail>(`/handoffs/${handoffId}`),
    refetchInterval: POLL_MS,
  });
  const say = useMutation({
    mutationFn: (text: string) => api.post<HandoffDetail>(`/handoffs/${handoffId}/message`, { text }),
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: (e) => setFailure(errorMessage(e)),
  });
  const d = q.data;
  return {
    detail: d,
    state: d && {
      events: d.events,
      screen: d.screen,
      // Only a joined teammate may speak, so the room treats the call as live only for them.
      call: { status: d.status === "joined" && d.callStatus === "live" ? "live" : "ended" },
      product: { name: d.product },
    },
    // No demo token: the teammate sees the product page itself and does not replay MetaMate's voice.
    callToken: undefined,
    busy: say.isPending,
    error: failure ?? (q.isError ? errorMessage(q.error) : null),
    send: (text) => {
      setFailure(null);
      if (text.trim() && !say.isPending) say.mutate(text.trim());
    },
    // Best effort, like the visitor's hang-up: leaving must never be blocked by a failed request.
    leave: () => void api.post(`/handoffs/${handoffId}/complete`, {}).catch(() => undefined),
  };
}

const clock = (sec: number) =>
  `${Math.floor(sec / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(sec % 60)
      .toString()
      .padStart(2, "0")}`;

/**
 * The meeting transcript: a running, read-only record of who said what, with the time. MetaMate's
 * words, the visitor's and any teammate's all land here. The box underneath is how the visitor
 * talks to MetaMate by typing.
 */
export function AgentChat({
  agent,
  visitorName,
  onClose,
}: {
  agent: MeetingAgent;
  visitorName: string;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const lines = (agent.state?.events ?? []).filter((e) => e.type !== "action");
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [lines.length]);
  const submit = () => {
    agent.send(text);
    setText("");
  };
  const speaker = (type: string, who: string | null) =>
    type === "agent_said"
      ? "MetaMate (AI)"
      : type === "teammate_said"
        ? (who ?? "Teammate")
        : visitorName || "You";
  return (
    <Stack
      sx={{
        height: "100%",
        minHeight: 0,
        p: 1.5,
        bgcolor: "background.paper",
        color: "text.primary",
      }}
      spacing={1.25}
    >
      <Stack direction="row" spacing={1} alignItems="center">
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" sx={{ lineHeight: 1.2 }}>
            Transcript
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Everything said in this meeting, as it happens
          </Typography>
        </Box>
        <IconButton size="small" aria-label="Hide transcript" onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>
      {agent.error && <Alert severity="warning">{agent.error}</Alert>}
      <Stack
        spacing={1}
        role="log"
        aria-live="polite"
        aria-label="Meeting transcript"
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.5 }}
      >
        {!agent.state && (
          <Typography variant="body2" color="text.secondary">
            MetaMate is joining…
          </Typography>
        )}
        {lines.map((e) =>
          e.type === "handoff" ? (
            <Typography
              key={e.id}
              variant="caption"
              color="text.secondary"
              sx={{ textAlign: "center" }}
            >
              {e.body}
            </Typography>
          ) : (
            <Box key={e.id}>
              <Stack direction="row" spacing={1} alignItems="baseline">
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 700,
                    color:
                      e.type === "agent_said"
                        ? "aiText"
                        : e.type === "teammate_said"
                          ? "humanText"
                          : "text.primary",
                  }}
                >
                  {speaker(e.type, e.who)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {clock(e.atSec)}
                </Typography>
              </Stack>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                {e.body}
              </Typography>
            </Box>
          ),
        )}
        {agent.busy && (
          <Typography variant="caption" color="text.secondary">
            MetaMate is typing…
          </Typography>
        )}
        <div ref={end} />
      </Stack>
      <Stack direction="row" spacing={0.5}>
        <TextField
          fullWidth
          size="small"
          placeholder="Type to MetaMate…"
          value={text}
          disabled={!agent.state || agent.state.call.status === "ended"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          slotProps={{ htmlInput: { maxLength: 500, "aria-label": "Message MetaMate" } }}
        />
        <IconButton
          color="primary"
          aria-label="Send"
          disabled={!text.trim() || agent.busy}
          onClick={submit}
        >
          <SendRoundedIcon />
        </IconButton>
      </Stack>
    </Stack>
  );
}
