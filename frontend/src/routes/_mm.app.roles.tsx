import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  Grid,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AddIcon from "@mui/icons-material/Add";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { RoleRow, RolesResponse } from "@/lib/types";
import { Card, CardContent } from "@mui/material";
import { ConfirmDialog, ErrorState, PageHeader, PageLoading, useToast } from "@/components/app/ui";

export const Route = createFileRoute("/_mm/app/roles")({
  head: () => ({ meta: [{ title: "Roles · MetaMate" }] }),
  component: RolesPage,
});

interface Form {
  name: string;
  responsibility: string;
  topics: string[];
  canJoinCalls: boolean;
  permissions: string[];
}

function RolesPage() {
  const { can, me } = useAuth();
  const manage = can("roles.manage");
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["roles"], queryFn: () => api.get<RolesResponse>("/roles") });
  const [edit, setEdit] = useState<{ id: string | null; form: Form } | null>(null);
  const [del, setDel] = useState<RoleRow | null>(null);

  const save = useMutation({
    mutationFn: (a: { id: string | null; form: Form }) =>
      a.id ? api.put(`/roles/${a.id}`, a.form) : api.post("/roles", a.form),
    onSuccess: (_, a) => {
      toast(a.id ? "Role updated" : "Role created");
      setEdit(null);
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
  const remove = useMutation({
    mutationFn: (r: RoleRow) => api.del(`/roles/${r.id}`),
    onSuccess: () => {
      toast("Role deleted");
      setDel(null);
      qc.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (e: Error) => {
      toast(e.message, "error");
      setDel(null);
    },
  });

  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const { roles, permissions, topics } = q.data!;
  const err = save.error as ApiError | null;
  const f = edit?.form;
  const setF = (p: Partial<Form>) => setEdit((x) => x && { ...x, form: { ...x.form, ...p } });
  const mayGrant = (p: string) => me.permissions.includes(p as never);

  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="A role is a job in your team. It says which questions the person answers on a call and what they can do here."
        actions={
          manage ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                save.reset();
                setEdit({
                  id: null,
                  form: {
                    name: "",
                    responsibility: "",
                    topics: [],
                    canJoinCalls: false,
                    permissions: [],
                  },
                });
              }}
            >
              New role
            </Button>
          ) : undefined
        }
      />
      <Grid container spacing={2.5}>
        {roles.map((r) => (
          <Grid key={r.id} size={{ xs: 12, md: 6, xl: 4 }}>
            <Card sx={{ height: "100%" }}>
              <CardContent
                sx={{ display: "flex", flexDirection: "column", gap: 1.25, height: "100%" }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h4">{r.name}</Typography>
                  <Stack direction="row" spacing={0.5}>
                    {r.isBuiltin && <Chip size="small" variant="outlined" label="Built in" />}
                    <Chip
                      size="small"
                      label={`${r.userCount} user${r.userCount === 1 ? "" : "s"}`}
                    />
                  </Stack>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                  {r.responsibility || "No description yet."}
                </Typography>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Joins calls about
                  </Typography>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                    {r.topics.length ? (
                      r.topics.map((t) => (
                        <Chip
                          key={t}
                          size="small"
                          color="primary"
                          variant="outlined"
                          label={topics[t] ?? t}
                        />
                      ))
                    ) : (
                      <Typography variant="caption">
                        {r.canJoinCalls ? "Any assigned topic" : "Does not join calls"}
                      </Typography>
                    )}
                  </Stack>
                </Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="caption">{r.permissions.length} permissions</Typography>
                  {manage && (
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => {
                          save.reset();
                          setEdit({
                            id: r.id,
                            form: {
                              name: r.name,
                              responsibility: r.responsibility,
                              topics: r.topics,
                              canJoinCalls: r.canJoinCalls,
                              permissions: r.permissions,
                            },
                          });
                        }}
                      >
                        Edit
                      </Button>
                      {!r.isBuiltin && (
                        <Button size="small" color="error" variant="text" onClick={() => setDel(r)}>
                          Delete
                        </Button>
                      )}
                    </Stack>
                  )}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <ConfirmDialog
        open={!!del}
        title="Delete this role?"
        text={`${del?.name} will be removed. Roles that still have people cannot be deleted.`}
        confirmLabel="Delete"
        danger
        busy={remove.isPending}
        onConfirm={() => del && remove.mutate(del)}
        onClose={() => setDel(null)}
      />

      <Dialog open={!!edit} onClose={() => setEdit(null)} maxWidth="md" fullWidth>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (edit) save.mutate(edit);
          }}
        >
          <DialogTitle>{edit?.id ? "Edit role" : "New role"}</DialogTitle>
          <DialogContent>
            {f && (
              <Stack spacing={2.5} sx={{ pt: 1 }}>
                {err && <Alert severity="error">{err.message}</Alert>}
                <TextField
                  label="Role name"
                  value={f.name}
                  onChange={(e) => setF({ name: e.target.value })}
                  error={!!err?.fields["name"]}
                  helperText={err?.fields["name"]}
                  required
                  autoFocus
                />
                <TextField
                  label="What this person is responsible for"
                  value={f.responsibility}
                  onChange={(e) => setF({ responsibility: e.target.value })}
                  multiline
                  minRows={2}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={f.canJoinCalls}
                      onChange={(e) => setF({ canJoinCalls: e.target.checked })}
                    />
                  }
                  label="Can join live demo calls"
                />
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Joins calls about
                  </Typography>
                  <ToggleButtonGroup
                    value={f.topics}
                    onChange={(_, v: string[]) => setF({ topics: v })}
                    sx={{ flexWrap: "wrap", gap: 1 }}
                  >
                    {Object.entries(topics).map(([k, label]) => (
                      <ToggleButton
                        key={k}
                        value={k}
                        size="small"
                        sx={{
                          textTransform: "none",
                          borderRadius: "6px !important",
                          border: "1px solid",
                          borderColor: "divider",
                        }}
                      >
                        {label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </Box>
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                    Permissions
                  </Typography>
                  <FormGroup sx={{ display: "grid", gridTemplateColumns: { sm: "1fr 1fr" } }}>
                    {Object.entries(permissions).map(([k, label]) => (
                      <FormControlLabel
                        key={k}
                        control={
                          <Checkbox
                            size="small"
                            checked={f.permissions.includes(k)}
                            disabled={!mayGrant(k)}
                            onChange={(e) =>
                              setF({
                                permissions: e.target.checked
                                  ? [...f.permissions, k]
                                  : f.permissions.filter((p) => p !== k),
                              })
                            }
                          />
                        }
                        label={<Typography variant="body2">{label}</Typography>}
                      />
                    ))}
                  </FormGroup>
                  <Typography variant="caption">
                    You can only grant permissions you have yourself.
                  </Typography>
                </Box>
              </Stack>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button variant="text" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={save.isPending}>
              Save role
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
