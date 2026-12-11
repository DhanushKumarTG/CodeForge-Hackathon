import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Card,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import StarOutlineRoundedIcon from "@mui/icons-material/StarOutlineRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { alpha } from "@mui/material/styles";
import type { CallFeedbackInput } from "@/lib/types";

const STAR_LABELS = ["Not great", "Could be better", "Okay", "Good", "Loved it"];

const NARRATIVE: { value: CallFeedbackInput["narrativeSound"]; label: string }[] = [
  { value: "natural", label: "Natural" },
  { value: "awkward", label: "Awkward" },
  { value: "clear", label: "Clear" },
  { value: "hard_to_follow", label: "Hard to follow" },
];

const PACE: { value: CallFeedbackInput["phraseReaction"]; label: string }[] = [
  { value: "about_right", label: "Just right" },
  { value: "fast", label: "Fast" },
  { value: "slow", label: "Slow" },
];

/** A compact, low-effort chip row. One tap is enough; every answer is optional after the stars. */
function ChoiceRow<T extends string>({
  label,
  hint,
  options,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <Box>
      <Stack direction="row" alignItems="baseline" spacing={1}>
        <Typography variant="subtitle2" sx={{ fontWeight: 650 }}>
          {label}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75} sx={{ mt: 1 }}>
        {options.map((option) => {
          const active = value === option.value;
          return (
            <ButtonBase
              key={option.value}
              onClick={() => onChange(option.value)}
              aria-pressed={active}
              sx={{
                px: 1.5,
                py: 0.6,
                borderRadius: 99,
                border: 1,
                borderColor: active ? "primary.main" : "divider",
                bgcolor: active ? (t) => alpha(t.palette.primary.main, 0.12) : "transparent",
                color: active ? "primary.main" : "text.secondary",
                fontSize: 13,
                fontWeight: 600,
                transition: "background-color .15s, border-color .15s, color .15s",
                "&:hover": {
                  borderColor: "primary.main",
                  color: "primary.main",
                  bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
                },
              }}
            >
              {option.label}
            </ButtonBase>
          );
        })}
      </Stack>
    </Box>
  );
}

/**
 * The feedback card shown immediately after a call ends. Kept deliberately short — stars first,
 * then two tap-to-answer rows and an optional note — so leaving feedback never feels like homework.
 */
export function CallFeedbackForm({
  productName,
  submitting,
  error,
  onSubmit,
  onSkip,
}: {
  productName: string;
  submitting: boolean;
  error: string | null;
  onSubmit: (feedback: CallFeedbackInput) => void;
  onSkip: () => void;
}) {
  const [stars, setStars] = useState(0);
  const [narrativeSound, setNarrativeSound] = useState<CallFeedbackInput["narrativeSound"]>();
  const [phraseReaction, setPace] = useState<CallFeedbackInput["phraseReaction"]>();
  const [wouldRecommend, setWouldRecommend] = useState<boolean | undefined>();
  const [foundUseful, setFoundUseful] = useState<boolean | undefined>();
  const [comment, setComment] = useState("");

  const submit = () => {
    if (!stars || submitting) return;
    onSubmit({
      stars,
      narrativeSound: narrativeSound ?? "natural",
      phraseReaction: phraseReaction ?? "about_right",
      ...(wouldRecommend !== undefined ? { wouldRecommend } : {}),
      ...(foundUseful !== undefined ? { foundUseful } : {}),
      ...(comment.trim() ? { comment: comment.trim() } : {}),
    });
  };

  return (
    <Card
      sx={{
        maxWidth: { xs: 520, sm: 680, md: 760 },
        width: "100%",
        mx: "auto",
        my: "auto",
        p: { xs: 2.5, sm: 4 },
        overflow: "auto",
      }}
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h2" component="h1" sx={{ fontSize: { xs: 24, sm: 30 } }}>
            How was that demo?
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            A few quick taps about your {productName} call — it helps us make the next one better.
          </Typography>
        </Box>

        <Box sx={{ display: "flex", flexDirection: "row", alignItems: "center" }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 650 }}>
            Overall, how did it go?
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ mt: 0.75 }} alignItems="center">
            {[1, 2, 3, 4, 5].map((n) => (
              <ButtonBase
                key={n}
                onClick={() => setStars(n)}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                sx={{ p: 0.25, color: n <= stars ? "warning.main" : "text.disabled", lineHeight: 0 }}
              >
                {n <= stars ? (
                  <StarRoundedIcon sx={{ fontSize: 32 }} />
                ) : (
                  <StarOutlineRoundedIcon sx={{ fontSize: 32 }} />
                )}
              </ButtonBase>
            ))}
            {stars > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                {STAR_LABELS[stars - 1]}
              </Typography>
            )}
          </Stack>
        </Box>

        <ChoiceRow
          label="The voice and narration"
          hint="Sounded…"
          options={NARRATIVE}
          value={narrativeSound}
          onChange={setNarrativeSound}
        />

        <ChoiceRow
          label="Reaction to your phrases"
          hint="Replies felt…"
          options={PACE}
          value={phraseReaction}
          onChange={setPace}
        />

        <Stack spacing={1.25}>
          <Typography variant="subtitle2" sx={{ fontWeight: 650 }}>
            Quick check <Typography component="span" variant="caption" color="text.secondary">(optional)</Typography>
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.25, maxWidth: 400 }}>
            {(
            [
              {
                label: "Would you recommend it?",
                value: wouldRecommend,
                set: setWouldRecommend,
                yes: "Yes",
                no: "Not yet",
              },
              {
                label: "Was it useful?",
                value: foundUseful,
                set: setFoundUseful,
                yes: "Yes",
                no: "No",
              },
            ] as const
          ).map((row) => (
            <Box key={row.label}>
              <Typography variant="caption" color="text.secondary">
                {row.label}
              </Typography>
              <Stack direction="row" spacing={0.75} sx={{ mt: 0.5 }}>
                <Button
                  size="small"
                  onClick={() => row.set(true)}
                  aria-pressed={row.value === true}
                  startIcon={<CheckRoundedIcon />}
                  sx={{
                    px: 1.5,
                    py: 0.5,
                    borderRadius: 99,
                    border: 1,
                    borderColor: row.value === true ? "success.main" : "divider",
                    bgcolor: row.value === true ? (t) => alpha(t.palette.success.main, 0.12) : "transparent",
                    color: row.value === true ? "success.main" : "text.secondary",
                    fontSize: 13,
                    fontWeight: 600,
                    minWidth: 0,
                  }}
                >
                  {row.yes}
                </Button>
                <Button
                  size="small"
                  onClick={() => row.set(false)}
                  aria-pressed={row.value === false}
                  startIcon={<CloseRoundedIcon />}
                  sx={{
                    px: 1.5,
                    py: 0.5,
                    borderRadius: 99,
                    border: 1,
                    borderColor: row.value === false ? "error.main" : "divider",
                    bgcolor: row.value === false ? (t) => alpha(t.palette.error.main, 0.12) : "transparent",
                    color: row.value === false ? "error.main" : "text.secondary",
                    fontSize: 13,
                    fontWeight: 600,
                    minWidth: 0,
                  }}
                >
                  {row.no}
                </Button>
              </Stack>
            </Box>
          ))}
          </Box>
        </Stack>

        <TextField
          label="Anything else? (optional)"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          multiline
          minRows={2}
          maxRows={4}
          slotProps={{ htmlInput: { maxLength: 1000 } }}
        />

        {error && <Alert severity="error">{error}</Alert>}

        <Stack direction="row" spacing={1} alignItems="center">
          <Button
            variant="contained"
            size="large"
            onClick={submit}
            disabled={!stars || submitting}
            sx={{ flex: 1 }}
          >
            {submitting ? "Sending…" : "Send feedback"}
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}
