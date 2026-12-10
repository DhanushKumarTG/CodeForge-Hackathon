import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Chip, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import { api, errorMessage } from "@/lib/api";
import type { AgentStatus, AgentTrace, AgentTryResult, Product } from "@/lib/types";
import { SCREEN_LABEL } from "@/lib/format";
import { ActorAvatar, Section, useActor } from "./ui";

interface Turn {
  role: "user" | "assistant";
  text: string;
  result?: AgentTryResult;
}

const topicName = (t: string) => t.replace(/_/g, " ");

function Facts({ r }: { r: AgentTryResult }) {
  const shown = r.events.find((e) => e.screen)?.screen;
  const gap = r.events.find((e) => e.type === "feature_gap")?.body;
  const t: AgentTrace | undefined = r.trace;
  return (
    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
      {shown && (
        <Chip
          size="small"
          color="primary"
          variant="outlined"
          label={`Showed ${SCREEN_LABEL[shown] ?? shown}`}
        />
      )}
      {r.offer && (
        <Chip size="small" color="secondary" label={`Would call: ${topicName(r.offer.topic)}`} />
      )}
      {gap && <Chip size="small" color="warning" variant="outlined" label={`Gap logged: ${gap}`} />}
      {t && (
        <Chip
          size="small"
          variant="outlined"
          label={
            t.brain === "llm"
              ? `${t.model ?? "model"} · ${(t.latencyMs / 1000).toFixed(1)}s · ${t.inputTokens ?? 0}+${t.outputTokens ?? 0} tokens`
              : `Rule-based · ${t.fallbackReason ?? ""}`
          }
        />
      )}
    </Stack>
  );
}

function Bubble({ turn }: { turn: Turn }) {
  const own = turn.role === "user";
  const a = useActor(own ? "prospect" : "ai");
  return (
    <Stack
      direction={own ? "row-reverse" : "row"}
      spacing={1}
      alignItems="flex-end"
      sx={{ alignSelf: own ? "flex-end" : "flex-start", maxWidth: "88%" }}
    >
      <ActorAvatar who={own ? "prospect" : "ai"} size={26} />
      <Box sx={{ minWidth: 0 }}>
        <Box
          sx={{
            px: 1.75,
            py: 1,
            borderRadius: 1.5,
            bgcolor: a.soft,
            border: 1,
            borderColor: own ? "divider" : `${a.color}66`,
          }}
        >
          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", color: "text.primary" }}>
            {turn.text}
          </Typography>
        </Box>
        {turn.result && <Facts r={turn.result} />}
      </Box>
    </Stack>
  );
}

/** Lets a product owner talk to the presenter agent exactly as a prospect would, and see what it did. */
export function AgentTester({ p }: { p: Product }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const status = useQuery({
    queryKey: ["agent-status"],
    queryFn: () => api.get<AgentStatus>("/agent/status"),
    refetchInterval: 15000,
  });

  const ask = useMutation({
    mutationFn: (q: { text: string; history: Turn[] }) =>
      api.post<AgentTryResult>("/agent/try", {
        productId: p.id,
        text: q.text,
        history: q.history.map((t) => ({ role: t.role, text: t.text })),
      }),
    onSuccess: (r) =>
      setTurns((t) => [...t, { role: "assistant", text: r.replies.join("\n"), result: r }]),
  });

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [turns, ask.isPending]);

  const send = (q: string) => {
    const v = q.trim();
    if (!v || ask.isPending) return;
    const history = turns;
    setTurns([...history, { role: "user", text: v }]);
    setText("");
    ask.mutate({ text: v, history });
  };

  const starters = [
    "What does this product do?",
    ...(p.productMap.features ?? []).slice(0, 2).map((f) => `Show me ${f.name}`),
    "How much does it cost?",
    "Can it do something it does not have?",
  ];
  const s = status.data;

  return (
    <Section
      title="Test the presenter agent"
      subtitle="Talk to MetaMate as a prospect would. It answers from what it learned and shows what it did."
      action={
        s && (
          <Chip
            size="small"
            color={s.mode === "llm" ? "success" : "default"}
            label={s.mode === "llm" ? `AI model: ${s.model}` : "Rule-based fallback"}
          />
        )
      }
    >
      {s?.mode === "rules" && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Using the built-in rule-based agent. {s.reason ?? ""} Add a real OPENROUTER_API_KEY to
          backend/.env to use an AI model.
        </Alert>
      )}
      {p.status === "draft" || p.status === "learning" ? (
        <Alert severity="warning">Let MetaMate finish learning this product before testing.</Alert>
      ) : (
        <Stack spacing={2}>
          <Stack
            spacing={1.5}
            sx={{
              height: 340,
              overflowY: "auto",
              p: 2,
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            {turns.length === 0 && (
              <Stack spacing={1} alignItems="flex-start">
                <Typography variant="body2" color="text.secondary">
                  Try one of these, or type your own question.
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {starters.map((q) => (
                    <Chip
                      key={q}
                      size="small"
                      variant="outlined"
                      label={q}
                      onClick={() => send(q)}
                    />
                  ))}
                </Stack>
              </Stack>
            )}
            {turns.map((t, i) => (
              <Bubble key={i} turn={t} />
            ))}
            {ask.isPending && (
              <Typography variant="caption" color="text.secondary">
                MetaMate is thinking…
              </Typography>
            )}
            {ask.isError && <Alert severity="error">{errorMessage(ask.error)}</Alert>}
            <div ref={end} />
          </Stack>
          <Stack direction="row" spacing={1}>
            <TextField
              fullWidth
              size="small"
              placeholder="Ask the agent anything…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send(text)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <Button
              variant="contained"
              endIcon={<SendRoundedIcon />}
              disabled={!text.trim() || ask.isPending}
              onClick={() => send(text)}
            >
              Send
            </Button>
            <Button
              variant="outlined"
              startIcon={<RestartAltIcon />}
              disabled={!turns.length}
              onClick={() => setTurns([])}
            >
              Reset
            </Button>
          </Stack>
        </Stack>
      )}
    </Section>
  );
}
