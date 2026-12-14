import { createFileRoute } from "@tanstack/react-router";
import { JuryPrototype } from "@/components/jury/JuryPrototype";

export const Route = createFileRoute("/_mm/jury")({
  head: () => ({ meta: [{ title: "Jury prototype · MetaMate" }] }),
  component: JuryPrototype,
});