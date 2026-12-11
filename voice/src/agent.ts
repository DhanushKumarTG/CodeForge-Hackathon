// The MetaMate voice agent: joins each LiveKit meeting room and runs the demo by voice.
// Run with `npm run agent` (development) or `npm run agent:start` (production).
import { fileURLToPath } from "node:url";
import { type JobContext, ServerOptions, cli, defineAgent, voice } from "@livekit/agents";
import { voiceConfig } from "./index.ts";
import { instructionsFor, roomInfo } from "./instructions.ts";

export default defineAgent({
  entry: async (ctx: JobContext) => {
    await ctx.connect();
    const product = roomInfo(ctx.room.metadata).product;
    const session = new voice.AgentSession(
      voiceConfig({ stt: { keyterms: product ? ["MetaMate", product] : ["MetaMate"] } }),
    );
    await session.start({
      agent: new voice.Agent({ instructions: instructionsFor(ctx.room.metadata) }),
      room: ctx.room,
    });
    session.generateReply({
      instructions: "Greet the visitor, say you are MetaMate, an AI demo assistant, and ask what they would like to see first.",
    });
  },
});

// No agentName, so LiveKit sends this agent to every new room in the project.
cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url) }));
