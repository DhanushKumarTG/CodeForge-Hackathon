import { Box } from "@mui/material";
import { MarketingLanding } from "@/components/marketing/MarketingLanding";

/** First screen on /jury: same marketing landing as `/`. */
export function JuryWelcomeEntry() {
  return (
    <Box
      className="dark bg-background text-foreground"
      sx={{
        mx: { xs: -2, md: -3 },
        mt: { xs: -2, md: -3 },
        minHeight: "100vh",
      }}
    >
      <MarketingLanding />
    </Box>
  );
}