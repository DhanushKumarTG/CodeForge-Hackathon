import { useState } from "react";
import {
  Box,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import PaletteOutlinedIcon from "@mui/icons-material/PaletteOutlined";
import { useColorMode } from "@/theme/AppThemeProvider";
import { THEMES, TOKENS } from "@/theme/tokens";

/** A small three-colour chip that previews a theme: its page, its action colour and its AI colour. */
function Swatch({ id }: { id: (typeof THEMES)[number]["id"] }) {
  const t = TOKENS[id];
  return (
    <Box
      aria-hidden
      sx={{
        width: 34,
        height: 22,
        borderRadius: 1,
        overflow: "hidden",
        display: "flex",
        border: 1,
        borderColor: "divider",
        bgcolor: t.background,
      }}
    >
      <Box sx={{ flex: 2, bgcolor: t.background }} />
      <Box sx={{ flex: 1, bgcolor: t.primary }} />
      <Box sx={{ flex: 1, bgcolor: t.ai }} />
    </Box>
  );
}

/** Lets anyone signed in pick how the app looks. The choice is saved on this device. */
export function ThemePicker() {
  const { theme, setTheme } = useColorMode();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title="Change theme">
        <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Change colour theme">
          <PaletteOutlinedIcon />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: { minWidth: 260, mt: 0.5 } } }}
      >
        <Typography
          variant="overline"
          sx={{ px: 2, py: 0.5, display: "block", color: "text.secondary" }}
        >
          Theme
        </Typography>
        {THEMES.map((t) => (
          <MenuItem
            key={t.id}
            selected={t.id === theme}
            onClick={() => {
              setTheme(t.id);
              setAnchor(null);
            }}
            sx={{ gap: 1.5, py: 1 }}
          >
            <Swatch id={t.id} />
            <ListItemText
              primary={t.label}
              secondary={t.description}
              slotProps={{
                primary: { variant: "body2", fontWeight: 600 },
                secondary: { variant: "caption" },
              }}
            />
            {t.id === theme && (
              <ListItemIcon sx={{ minWidth: 0 }}>
                <CheckRoundedIcon fontSize="small" color="primary" />
              </ListItemIcon>
            )}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
