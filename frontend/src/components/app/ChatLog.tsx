import { useEffect, useRef } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { DemoEvent } from "@/lib/types";
import { ActorAvatar, useActor, type Actor } from "./ui";

const actorOf = (t: DemoEvent["type"]): Actor =>
  t === "agent_said" ? "ai" : t === "teammate_said" ? "human" : "prospect";

function Bubble({ e, own, label }: { e: DemoEvent; own: boolean; label: string }) {
  const who = actorOf(e.type);
  const a = useActor(who);
  return (
    <Stack
      direction={own ? "row-reverse" : "row"}
      spacing={1}
      alignItems="flex-end"
      sx={{ alignSelf: own ? "flex-end" : "flex-start", maxWidth: "88%" }}
    >
      <ActorAvatar who={who} size={26} />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="caption"
          sx={{ display: "block", textAlign: own ? "right" : "left", mb: 0.25, color: a.text }}
        >
          {own ? "You" : label}
        </Typography>
        <Box
          sx={{
            px: 1.75,
            py: 1,
            borderRadius: 1.5,
            borderBottomRightRadius: own ? 0.5 : undefined,
            borderBottomLeftRadius: own ? undefined : 0.5,
            bgcolor: a.soft,
            border: `1px solid ${a.color}${who === "prospect" ? "" : "66"}`,
            borderColor: who === "prospect" ? "divider" : undefined,
          }}
        >
          <Typography variant="body2" sx={{ color: "text.primary", whiteSpace: "pre-wrap" }}>
            {e.body}
          </Typography>
        </Box>
      </Box>
    </Stack>
  );
}

/** The conversation as bubbles. `me` decides which side is "yours". */
export function ChatLog({
  events,
  me,
  height = 380,
}: {
  events: DemoEvent[];
  me: "prospect" | "teammate";
  height?: number | string;
}) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [events.length]);
  const mine = me === "prospect" ? "prospect_said" : "teammate_said";

  return (
    <Stack
      spacing={1.25}
      sx={{ height, overflowY: "auto", pr: 0.5 }}
      role="log"
      aria-live="polite"
      aria-label="Conversation"
    >
      {events
        .filter((e) => e.type !== "action")
        .map((e) => {
          if (e.type === "handoff") {
            return (
              <Typography
                key={e.id}
                variant="caption"
                sx={{
                  alignSelf: "center",
                  px: 1.5,
                  py: 0.5,
                  borderRadius: 99,
                  bgcolor: "action.hover",
                  textAlign: "center",
                }}
              >
                {e.body}
              </Typography>
            );
          }
          const own = e.type === mine;
          const label =
            e.type === "agent_said"
              ? "MetaMate"
              : e.type === "teammate_said"
                ? (e.who ?? "Teammate")
                : e.type === "prospect_said"
                  ? "Prospect"
                  : "";
          return <Bubble key={e.id} e={e} own={own} label={label} />;
        })}
      <div ref={end} />
    </Stack>
  );
}
