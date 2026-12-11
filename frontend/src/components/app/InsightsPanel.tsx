import { useEffect, useRef } from "react";
import { Alert, Box, Button, Chip, Grid, LinearProgress, Stack, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RefreshIcon from "@mui/icons-material/Refresh";
import { api } from "@/lib/api";
import { clock } from "@/lib/format";
import type { CallDetail, Insights } from "@/lib/types";
import { Section, useToast } from "@/components/app/ui";

const SEVERITY = { low: "default", medium: "warning", high: "error" } as const;
const ANSWERED = {
  agent: "MetaMate answered",
  human: "A teammate answered",
  unanswered: "Not answered",
} as const;

/** A moment in the call the claim comes from, so anyone can check it against the transcript. */
function At({ sec }: { sec: number }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={clock(sec)}
      sx={{ fontVariantNumeric: "tabular-nums", height: 22 }}
    />
  );
}

function Row({ at, children }: { at: number | number[]; children: React.ReactNode }) {
  const list = Array.isArray(at) ? at : [at];
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ py: 0.75 }}>
      <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0, pt: 0.1, minWidth: 54 }}>
        {list.map((s) => (
          <At key={s} sec={s} />
        ))}
      </Stack>
      <Box sx={{ minWidth: 0 }}>{children}</Box>
    </Stack>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <Typography variant="body2" color="text.secondary">
      {text}
    </Typography>
  );
}

function ScoreBar({ value }: { value: number }) {
  const color = value >= 70 ? "success" : value >= 40 ? "warning" : "error";
  return (
    <Box>
      <Stack direction="row" alignItems="baseline" spacing={1}>
        <Typography sx={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>{value}</Typography>
        <Typography color="text.secondary">/ 100 interest</Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={value}
        color={color}
        sx={{ mt: 1.5, height: 8, borderRadius: 4 }}
      />
    </Box>
  );
}

/**
 * The Insights agent's report for a call: interest score, what was asked and where the prospect got lost,
 * objections, requests, what the product team should do, and a follow-up email ready to send.
 * It is written when the call ends; for a call that has none yet, this asks for it once.
 */
export function InsightsPanel({ detail }: { detail: CallDetail }) {
  const { call, insights } = detail;
  const qc = useQueryClient();
  const toast = useToast();
  const asked = useRef(false);
  const run = useMutation({
    mutationFn: () => api.post<Insights>(`/calls/${call.id}/insights`),
    onSuccess: (data) => {
      qc.setQueryData<CallDetail>(["call", call.id], (old) =>
        old ? { ...old, insights: data } : old,
      );
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  // An ended call without a report (an older call, or the report is still being written) is asked for once.
  const ended = call.status === "ended";
  useEffect(() => {
    if (ended && !insights && !asked.current) {
      asked.current = true;
      run.mutate();
    }
  }, [ended, insights, run]);

  if (!ended) return null;

  if (!insights) {
    return (
      <Section title="Insights" subtitle="The Insights agent is reading the call">
        {run.isError ? (
          <Alert
            severity="warning"
            action={
              <Button size="small" onClick={() => run.mutate()}>
                Try again
              </Button>
            }
          >
            The report could not be written.
          </Alert>
        ) : (
          <LinearProgress />
        )}
      </Section>
    );
  }

  const copy = () => {
    const text = `Subject: ${insights.followUpEmail.subject}\n\n${insights.followUpEmail.body}`;
    void navigator.clipboard
      .writeText(text)
      .then(() => toast("Email copied", "success"))
      .catch(() => toast("Could not copy. Select the text instead.", "error"));
  };

  return (
    <Stack spacing={2.5} sx={{ mb: 2.5 }}>
      <Section
        title="Insights"
        subtitle={
          insights.by === "model"
            ? `Written by the Insights agent${insights.model ? ` (${insights.model})` : ""}. Times point to the transcript.`
            : "Written from the recorded events by the built-in rules. Times point to the transcript."
        }
        action={
          <Button
            size="small"
            startIcon={<RefreshIcon />}
            onClick={() => run.mutate()}
            disabled={run.isPending}
          >
            {run.isPending ? "Writing…" : "Rewrite"}
          </Button>
        }
      >
        {insights.note && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {insights.note}
          </Alert>
        )}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <ScoreBar value={insights.interestScore.value} />
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              {insights.interestScore.reason}
            </Typography>
            {insights.interestScore.evidence.length > 0 && (
              <Stack direction="row" spacing={0.5} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                {insights.interestScore.evidence.map((s) => (
                  <At key={s} sec={s} />
                ))}
              </Stack>
            )}
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            <Stack spacing={0.75}>
              {insights.summary.map((line, i) => (
                <Typography key={i}>{line}</Typography>
              ))}
            </Stack>
          </Grid>
        </Grid>
      </Section>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Stack spacing={2.5}>
            <Section title="Questions asked" fill>
              {insights.questions.length === 0 ? (
                <Empty text="No questions were asked." />
              ) : (
                insights.questions.map((q, i) => (
                  <Row key={i} at={q.atSec}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {q.text}
                    </Typography>
                    <Stack direction="row" spacing={0.75} sx={{ mt: 0.25 }}>
                      {q.topic && <Chip size="small" label={q.topic} sx={{ height: 20 }} />}
                      <Typography variant="caption" color="text.secondary">
                        {ANSWERED[q.answeredBy]}
                      </Typography>
                    </Stack>
                  </Row>
                ))
              )}
            </Section>
            <Section title="Where they got lost" fill>
              {insights.confusionPoints.length === 0 ? (
                <Empty text="No confusion was recorded." />
              ) : (
                insights.confusionPoints.map((c, i) => (
                  <Row key={i} at={c.atSec}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {c.screen ?? "The screen"}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {c.note}
                    </Typography>
                  </Row>
                ))
              )}
            </Section>
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Stack spacing={2.5}>
            <Section title="Objections" fill>
              {insights.objections.length === 0 ? (
                <Empty text="No objections were raised." />
              ) : (
                insights.objections.map((o, i) => (
                  <Row key={i} at={o.atSec}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip
                        size="small"
                        color={SEVERITY[o.severity]}
                        label={o.severity}
                        sx={{ height: 20 }}
                      />
                      <Typography variant="body2">{o.text}</Typography>
                    </Stack>
                  </Row>
                ))
              )}
            </Section>
            <Section title="Asked for, not in the product" fill>
              {insights.featureRequests.length === 0 ? (
                <Empty text="No missing features came up." />
              ) : (
                insights.featureRequests.map((f, i) => (
                  <Row key={i} at={f.atSec}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {f.feature}
                    </Typography>
                    {f.note && (
                      <Typography variant="body2" color="text.secondary">
                        {f.note}
                      </Typography>
                    )}
                  </Row>
                ))
              )}
            </Section>
            <Section title="When a person stepped in" fill>
              {insights.handoffs.length === 0 ? (
                <Empty text="No teammate was needed." />
              ) : (
                insights.handoffs.map((h, i) => (
                  <Row key={i} at={h.atSec}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {h.who ?? "A teammate"}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {h.reason}
                    </Typography>
                  </Row>
                ))
              )}
            </Section>
          </Stack>
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Section title="For the product team" subtitle="Recommended follow-ups" fill>
            {insights.productActions.length === 0 ? (
              <Empty text="Nothing to follow up on from this call." />
            ) : (
              insights.productActions.map((a, i) => (
                <Row key={i} at={a.evidence}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {a.action}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {a.why}
                  </Typography>
                </Row>
              ))
            )}
          </Section>
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Section
            title="Follow-up email"
            subtitle="A draft for the sales or account owner"
            action={
              <Button size="small" startIcon={<ContentCopyIcon />} onClick={copy}>
                Copy
              </Button>
            }
            fill
          >
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <AutoAwesomeIcon sx={{ fontSize: 16, color: "aiText" }} />
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {insights.followUpEmail.subject}
              </Typography>
            </Stack>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
              {insights.followUpEmail.body}
            </Typography>
          </Section>
        </Grid>
      </Grid>
    </Stack>
  );
}
