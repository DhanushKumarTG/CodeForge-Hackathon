import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError, DEFAULT_PRODUCT, DEFAULT_WORKSPACE } from "@/lib/api";
import { Logo } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/demo/")({
  validateSearch: (s: Record<string, unknown>): { workspace?: string; product?: string } => ({
    ...(typeof s["workspace"] === "string" ? { workspace: s["workspace"] } : {}),
    // "Try it as a prospect" on a product opens this form with that product already chosen.
    ...(typeof s["product"] === "string" ? { product: s["product"] } : {}),
  }),
  head: () => ({ meta: [{ title: "Request a demo · MetaMate" }] }),
  component: RequestDemo,
});

function RequestDemo() {
  const { workspace: fromLink, product: productFromLink } = Route.useSearch();
  const workspace = fromLink ?? DEFAULT_WORKSPACE;
  const navigate = useNavigate();
  const [f, setF] = useState({
    name: "",
    email: "",
    company: "",
    goal: "",
    mode: "team" as "solo" | "team",
    productId: productFromLink ?? DEFAULT_PRODUCT,
  });
  const ws = useQuery({
    queryKey: ["workspace", workspace],
    queryFn: () =>
      api.get<{ name: string; products: { id: string; name: string }[] }>(
        `/demo/workspaces/${encodeURIComponent(workspace)}`,
      ),
    enabled: !!workspace,
    retry: false,
  });
  const req = useMutation({
    mutationFn: () =>
      api.post<{ demoToken: string; meetingToken: string | null }>("/demo/meeting-requests", {
        workspace,
        ...f,
        company: f.company || undefined,
        productId: f.productId || ws.data?.products[0]?.id,
        goal: f.goal || undefined,
      }),
    // The demo runs in a meeting room (video, the product, MetaMate). If a room could not be made,
    // the plain demo call still works with the same request.
    onSuccess: (r) =>
      r.meetingToken
        ? navigate({
            to: "/meeting/$token",
            params: { token: r.meetingToken },
            search: { name: f.name.trim(), call: r.demoToken },
          })
        : navigate({ to: "/demo/$token", params: { token: r.demoToken } }),
  });
  const err = req.error as ApiError | null;
  const set =
    (k: "name" | "email" | "company" | "goal") => (e: React.ChangeEvent<HTMLInputElement>) =>
      setF((p) => ({ ...p, [k]: e.target.value }));

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: "background.default",
        color: "text.primary",
        display: "grid",
        placeItems: "center",
        p: 2.5,
        background: (t) =>
          `radial-gradient(900px 480px at 50% -10%, ${t.palette.primary.main}22, transparent 60%), ${t.palette.background.default}`,
      }}
    >
      <Box sx={{ width: "100%", maxWidth: 560 }}>
        <Stack alignItems="center" sx={{ mb: 3 }}>
          <Logo size={34} />
        </Stack>
        <Card sx={{ p: { xs: 2.5, sm: 4 } }}>
          <Typography variant="h2" component="h1">
            See{" "}
            {(ws.data?.products.find((x) => x.id === f.productId) ?? ws.data?.products[0])?.name ??
              "the product"}{" "}
            in action
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.75, mb: 3 }}>
            {ws.data
              ? `A live demo from ${ws.data.name}, starting in about a minute. No sign-up.`
              : "Tell us a little about you and the demo starts right away."}
          </Typography>
          {!workspace && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              This page needs a company link, like /demo?workspace=tasknest.
            </Alert>
          )}
          {ws.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {(ws.error as Error).message}
            </Alert>
          )}
          {err && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {err.message}
            </Alert>
          )}
          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              req.mutate();
            }}
          >
            <Stack spacing={2}>
              {(ws.data?.products.length ?? 0) > 1 &&
                !ws.data?.products.some((x) => x.id === f.productId) && (
                  <TextField
                    select
                    label="Which product would you like to see?"
                    value={f.productId || ws.data!.products[0]!.id}
                    onChange={(e) => setF((p) => ({ ...p, productId: e.target.value }))}
                  >
                    {ws.data!.products.map((x) => (
                      <MenuItem key={x.id} value={x.id}>
                        {x.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Your name"
                  value={f.name}
                  onChange={set("name")}
                  error={!!err?.fields["name"]}
                  helperText={err?.fields["name"]}
                  required
                  autoFocus
                />
                <TextField
                  label="Work email"
                  type="email"
                  value={f.email}
                  onChange={set("email")}
                  error={!!err?.fields["email"]}
                  helperText={err?.fields["email"]}
                  required
                />
              </Stack>
              <TextField label="Company (optional)" value={f.company} onChange={set("company")} />
              <TextField
                label="What do you want to get out of it? (optional)"
                value={f.goal}
                onChange={set("goal")}
                placeholder="Track our deliveries and know who owns what"
              />
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  Who should be on the call?
                </Typography>
                <RadioGroup
                  value={f.mode}
                  onChange={(e) => setF((p) => ({ ...p, mode: e.target.value as "solo" | "team" }))}
                >
                  <FormControlLabel
                    value="team"
                    control={<Radio />}
                    label={
                      <Typography>
                        MetaMate{" "}
                        <Typography component="span" color="text.secondary">
                          and a teammate when needed
                        </Typography>
                      </Typography>
                    }
                  />
                  <FormControlLabel
                    value="solo"
                    control={<Radio />}
                    label={
                      <Typography>
                        MetaMate only{" "}
                        <Typography component="span" color="text.secondary">
                          (we follow up by email)
                        </Typography>
                      </Typography>
                    }
                  />
                </RadioGroup>
              </Box>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={req.isPending || !workspace || ws.isError || !f.name || !f.email}
              >
                {req.isPending ? "Setting up…" : "Start my demo"}
              </Button>
              <Stack direction="row" spacing={1} justifyContent="center">
                <Chip size="small" variant="outlined" label="You will talk with an AI assistant" />
                <Chip size="small" variant="outlined" label="Takes about 5 minutes" />
              </Stack>
            </Stack>
          </Box>
        </Card>
      </Box>
    </Box>
  );
}
