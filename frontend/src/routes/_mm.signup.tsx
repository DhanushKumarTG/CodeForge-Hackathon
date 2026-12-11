import { useMemo, useState } from "react";
import { Link as RouterLink, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Link,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthLayout } from "@/components/app/AuthLayout";
import { GoogleSignInButton } from "@/components/app/OAuthButtons";
import { api, ApiError } from "@/lib/api";
import type { Me, Plan } from "@/lib/types";

export const Route = createFileRoute("/_mm/signup")({
  head: () => ({ meta: [{ title: "Create your workspace · MetaMate" }] }),
  component: SignupPage,
});

const PLANS: { key: Plan; name: string; seats: number; minutes: number; blurb: string }[] = [
  {
    key: "starter",
    name: "Starter",
    seats: 5,
    minutes: 100,
    blurb: "Try MetaMate with a small team.",
  },
  { key: "team", name: "Team", seats: 20, minutes: 500, blurb: "For a sales and solutions team." },
  {
    key: "business",
    name: "Business",
    seats: 100,
    minutes: 2000,
    blurb: "Many products, many teams.",
  },
];
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

function SignupPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [f, setF] = useState({
    name: "",
    slug: "",
    website: "",
    industry: "",
    plan: "team" as Plan,
    fullName: "",
    username: "",
    email: "",
    mobile: "",
    password: "",
  });
  const slugOk = /^[a-z0-9][a-z0-9 ,-]{1,38}[a-z0-9]$/.test(f.slug);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => {
    // The company address is a short name, so strip anything else (like "@" or ".") as it is typed.
    const v =
      k === "slug" ? e.target.value.toLowerCase().replace(/[^a-z0-9 ,-]/g, "") : e.target.value;
    setF((p) => ({ ...p, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(v) } : {}) }));
    if (k === "slug") setSlugTouched(true);
  };

  const signup = useMutation({
    mutationFn: () =>
      api.post<Me>("/auth/signup", {
        entity: {
          name: f.name,
          slug: f.slug,
          website: f.website,
          industry: f.industry || undefined,
          plan: f.plan,
        },
        admin: {
          fullName: f.fullName,
          username: f.username,
          email: f.email,
          mobile: f.mobile,
          password: f.password,
        },
      }),
    onSuccess: (me) => {
      qc.setQueryData(["me"], me);
      void navigate({ to: "/app" });
    },
  });
  const err = signup.error as ApiError | null;
  const fe = (k: string) => err?.fields[k];

  const valid = useMemo(
    () => [
      f.name.trim().length >= 2 && slugOk,
      true,
      f.fullName.trim().length >= 2 &&
        /^[a-zA-Z0-9._@+-]{3,60}$/.test(f.username) &&
        /.+@.+\..+/.test(f.email) &&
        f.password.length >= 8,
    ],
    [f],
  );

  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="Set up your company, choose a plan and create the first account. It takes about two minutes."
      wide
    >
      <Stepper activeStep={step} sx={{ mb: 3 }}>
        {["Company", "Plan", "Your account"].map((l) => (
          <Step key={l}>
            <StepLabel>{l}</StepLabel>
          </Step>
        ))}
      </Stepper>
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) setStep(step + 1);
          else signup.mutate();
        }}
        noValidate
      >
        <Stack spacing={2}>
          {err && (
            <Alert severity="error">
              {err.message}
              {Object.values(err.fields).length ? `: ${Object.values(err.fields).join(", ")}` : ""}
            </Alert>
          )}
          {step === 0 && (
            <>
              <TextField
                label="Company name"
                value={f.name}
                onChange={set("name")}
                autoFocus
                required
              />
              <TextField
                label="Company address"
                value={f.slug}
                onChange={set("slug")}
                error={!!fe("entity.slug") || (f.slug.length > 0 && !slugOk)}
                helperText={
                  fe("entity.slug") ??
                  (f.slug.length > 0 && !slugOk
                    ? "Use 3 to 40 characters. Letters, numbers, spaces, commas and dashes, starting and ending with a letter or number."
                    : "The name used to sign in and in demo links, like companya or company a, chennai. Not an email.")
                }
                required
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Website"
                  placeholder="https://yourcompany.com"
                  value={f.website}
                  onChange={set("website")}
                  error={!!fe("entity.website")}
                  helperText={fe("entity.website")}
                />
                <TextField label="Industry" value={f.industry} onChange={set("industry")} />
              </Stack>
            </>
          )}
          {step === 1 && (
            <Stack spacing={1.5}>
              {PLANS.map((p) => {
                const on = f.plan === p.key;
                return (
                  <Card
                    key={p.key}
                    onClick={() => setF((x) => ({ ...x, plan: p.key }))}
                    role="radio"
                    aria-checked={on}
                    tabIndex={0}
                    onKeyDown={(e) =>
                      (e.key === " " || e.key === "Enter") && setF((x) => ({ ...x, plan: p.key }))
                    }
                    sx={{
                      p: 2,
                      cursor: "pointer",
                      borderColor: on ? "primary.main" : "divider",
                      boxShadow: on ? `0 0 0 2px ${theme.palette.primary.main}55` : "none",
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <Typography variant="h4">{p.name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {p.blurb}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1}>
                        <Chip size="small" variant="outlined" label={`${p.seats} users`} />
                        <Chip
                          size="small"
                          variant="outlined"
                          label={`${p.minutes} demo min / month`}
                        />
                      </Stack>
                    </Stack>
                  </Card>
                );
              })}
              <Typography variant="caption">
                No payment is taken here. You can change the plan later under Company and plan.
              </Typography>
            </Stack>
          )}
          {step === 2 && (
            <>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Your full name"
                  value={f.fullName}
                  onChange={set("fullName")}
                  autoFocus
                  required
                />
                <TextField
                  label="Username"
                  value={f.username}
                  onChange={set("username")}
                  error={!!fe("admin.username")}
                  helperText={fe("admin.username") ?? "You sign in with this"}
                  autoComplete="username"
                  required
                />
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Work email"
                  type="email"
                  value={f.email}
                  onChange={set("email")}
                  error={!!fe("admin.email")}
                  helperText={fe("admin.email")}
                  required
                />
                <TextField
                  label="Mobile (optional)"
                  placeholder="+919800011111"
                  value={f.mobile}
                  onChange={set("mobile")}
                  error={!!fe("admin.mobile")}
                  helperText={fe("admin.mobile") ?? "With country code"}
                />
              </Stack>
              <TextField
                label="Password"
                type="password"
                value={f.password}
                onChange={set("password")}
                autoComplete="new-password"
                helperText="At least 8 characters"
                required
              />
            </>
          )}
          <Stack direction="row" spacing={1.5} justifyContent="space-between" sx={{ pt: 1 }}>
            <Button variant="text" disabled={step === 0} onClick={() => setStep(step - 1)}>
              Back
            </Button>
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={!valid[step] || signup.isPending}
            >
              {step < 2 ? "Continue" : signup.isPending ? "Creating…" : "Create workspace"}
            </Button>
          </Stack>
          <GoogleSignInButton label="Sign up with Google" />
          <Typography variant="body2" color="text.secondary" textAlign="center">
            Already have a workspace?{" "}
            <Link component={RouterLink} to="/login" underline="hover" sx={{ color: "accent" }}>
              Sign in
            </Link>
          </Typography>
        </Stack>
      </Box>
    </AuthLayout>
  );
}
