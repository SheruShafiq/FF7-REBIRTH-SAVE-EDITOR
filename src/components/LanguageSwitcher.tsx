import LanguageIcon from "@mui/icons-material/Language";
import { Box, MenuItem, Select, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "../i18n";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const handleLanguageChange = (newLanguage: SupportedLanguage) => {
    i18n.changeLanguage(newLanguage);
    // Update HTML dir attribute for RTL languages
    document.documentElement.dir = newLanguage === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = newLanguage;
  };

  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{
        alignItems: "center",
        px: 2,
        py: 1,
      }}
    >
      <LanguageIcon
        sx={{
          fontSize: 18,
          color: "rgba(220, 245, 255, 0.7)",
          flexShrink: 0,
        }}
      />
      <Select
        size="small"
        value={i18n.language as SupportedLanguage}
        onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
        sx={{
          flex: 1,
          fontSize: 12,
          color: "rgba(220, 245, 255, 0.9)",
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(165, 231, 255, 0.3)",
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(165, 231, 255, 0.5)",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(165, 231, 255, 0.7)",
          },
          "& .MuiSvgIcon-root": {
            color: "rgba(220, 245, 255, 0.7)",
          },
        }}
      >
        {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
          <MenuItem key={code} value={code}>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                width: "100%",
                gap: 2,
              }}
            >
              <Typography variant="body2">{lang.nativeName}</Typography>
              <Typography variant="caption" color="textSecondary">
                ({lang.name})
              </Typography>
            </Box>
          </MenuItem>
        ))}
      </Select>
    </Stack>
  );
}
