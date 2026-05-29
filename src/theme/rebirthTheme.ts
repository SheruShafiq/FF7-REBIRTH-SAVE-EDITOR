import { createTheme } from "@mui/material";

const colors = {
  cyan: "#82f4ff",
  cyanBright: "#bdfcff",
  cyanSoft: "rgba(130, 244, 255, 0.34)",
  gold: "#d8bd6f",
  panel: "rgba(3, 34, 84, 0.48)",
  panelDark: "rgba(0, 8, 24, 0.56)",
  row: "rgba(2, 17, 45, 0.54)",
  rowSelected: "linear-gradient(90deg, rgba(77, 232, 255, 0.42), rgba(0, 92, 210, 0.68) 46%, rgba(0, 11, 32, 0.34))",
  stroke: "rgba(165, 231, 255, 0.32)",
  strokeFaint: "rgba(165, 231, 255, 0.16)",
};

const fonts = {
  body: '"Futura PT Medium", "Futura PT", Futura, "Avenir Next", "Segoe UI", sans-serif',
  display: '"Futura PT Book", "Futura PT", Futura, "Avenir Next", "Segoe UI", sans-serif',
  label: '"Futura PT Demi", "Futura PT Medium", "Futura PT", Futura, "Avenir Next", "Segoe UI", sans-serif',
};

export const rebirthTheme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#040915",
      paper: colors.panel,
    },
    primary: {
      main: colors.cyan,
    },
    secondary: {
      main: colors.gold,
    },
    error: {
      main: "#ff766d",
    },
    success: {
      main: "#87d37c",
    },
  },
  shape: {
    borderRadius: 4,
  },
  typography: {
    fontFamily: fonts.body,
    button: {
      fontFamily: fonts.label,
      fontSize: 13,
      fontWeight: 500,
      letterSpacing: 0,
      textTransform: "none",
    },
    caption: {
      fontFamily: fonts.label,
    },
    body1: {
      fontFamily: fonts.body,
      fontSize: 15,
      lineHeight: 1.35,
    },
    body2: {
      fontFamily: fonts.body,
      fontSize: 14,
      lineHeight: 1.35,
    },
    h1: {
      fontFamily: fonts.display,
      fontWeight: 400,
      letterSpacing: 0,
    },
    h2: {
      fontFamily: fonts.display,
      fontWeight: 400,
      letterSpacing: 0,
    },
    h3: {
      fontFamily: fonts.display,
      fontWeight: 300,
      letterSpacing: 0,
      textShadow: `0 0 14px ${colors.cyanSoft}`,
    },
    h4: {
      fontFamily: fonts.display,
      fontWeight: 400,
      letterSpacing: 0,
    },
    h5: {
      fontFamily: fonts.display,
      fontWeight: 400,
      letterSpacing: 0,
    },
    h6: {
      fontFamily: fonts.display,
      fontWeight: 400,
      letterSpacing: 0,
    },
    overline: {
      fontFamily: fonts.label,
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: 0,
      lineHeight: 1.2,
      textTransform: "uppercase",
    },
    subtitle1: {
      fontFamily: fonts.display,
    },
    subtitle2: {
      fontFamily: fonts.display,
      fontSize: 13,
      fontWeight: 700,
      lineHeight: 1.25,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        ":root": {
          "--rebirth-font-body": fonts.body,
          "--rebirth-font-display": fonts.display,
          "--rebirth-font-label": fonts.label,
          "--rebirth-cyan": colors.cyan,
          "--rebirth-cyan-bright": colors.cyanBright,
          "--rebirth-cyan-soft": colors.cyanSoft,
          "--rebirth-gold": colors.gold,
          "--rebirth-panel": colors.panel,
          "--rebirth-panel-dark": colors.panelDark,
          "--rebirth-row": colors.row,
          "--rebirth-row-selected": colors.rowSelected,
          "--rebirth-stroke": colors.stroke,
          "--rebirth-stroke-faint": colors.strokeFaint,
          "--space-1": "4px",
          "--space-2": "8px",
          "--space-3": "12px",
          "--space-4": "16px",
          "--space-5": "24px",
          "--space-6": "32px",
        },
        body: {
          background: "#040915",
          fontFamily: fonts.body,
        },
        "button, input, textarea, select": {
          font: "inherit",
        },
        "h1, h2, h3, h4, h5, h6": {
          fontFamily: fonts.display,
        },
        "::selection": {
          color: "#001827",
          background: colors.cyan,
        },
        "*": {
          scrollbarColor: `${colors.cyanSoft} rgba(0,0,0,0.28)`,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          borderBottom: `1px solid ${colors.stroke}`,
          background: "linear-gradient(90deg, rgba(3, 20, 50, 0.92), rgba(0, 0, 0, 0.2))",
          backdropFilter: "blur(16px)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          minHeight: 38,
          borderRadius: 0,
          clipPath: "polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)",
          paddingInline: 18,
        },
        contained: {
          color: "#001827",
          background: `linear-gradient(90deg, ${colors.cyan}, #63bfff)`,
          boxShadow: `0 0 18px ${colors.cyanSoft}`,
        },
        outlined: {
          borderColor: "rgba(141, 232, 255, 0.44)",
          color: "#e6fbff",
          background: "rgba(0, 8, 22, 0.38)",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          height: 24,
          borderRadius: 2,
          border: `1px solid ${colors.stroke}`,
          color: "#e6fbff",
          background: "rgba(0, 0, 0, 0.34)",
        },
        label: {
          paddingInline: 8,
          fontSize: 12,
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          position: "relative",
          minHeight: 50,
          borderTop: `1px solid ${colors.stroke}`,
          paddingBlock: 0,
          paddingLeft: 20,
          paddingRight: 18,
          color: "rgba(238, 248, 255, 0.82)",
          background: "linear-gradient(90deg, rgba(0, 0, 0, 0.72), rgba(0, 12, 38, 0.5), rgba(2, 36, 83, 0.14))",
          transition: "background 120ms ease, color 120ms ease, box-shadow 120ms ease",
          "&::before": {
            content: "\"\"",
            position: "absolute",
            insetBlock: 0,
            left: 0,
            width: 2,
            background: "transparent",
          },
          "&:last-child": {
            borderBottom: `1px solid ${colors.stroke}`,
          },
          "&:hover": {
            background: "linear-gradient(90deg, rgba(0, 20, 54, 0.84), rgba(0, 58, 132, 0.38), rgba(0, 0, 0, 0.16))",
          },
          "&.Mui-selected": {
            color: "#fff",
            background: colors.rowSelected,
            boxShadow: `inset 3px 0 0 ${colors.cyan}, 0 0 18px rgba(30, 176, 255, 0.28)`,
            "&::before": {
              background: colors.cyanBright,
              boxShadow: `0 0 18px ${colors.cyan}`,
            },
          },
        },
      },
    },
    MuiListItemText: {
      styleOverrides: {
        primary: {
          fontSize: 17,
          fontWeight: 500,
          lineHeight: 1.15,
          textShadow: "0 0 10px rgba(82, 213, 255, 0.2)",
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          borderBottom: `1px solid ${colors.strokeFaint}`,
          "&.Mui-selected": {
            background: colors.rowSelected,
          },
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          alignItems: "flex-start",
          minHeight: 40,
          paddingBlock: 8,
          paddingInline: 14,
          color: "rgba(237, 249, 255, 0.76)",
          borderBottom: `1px solid ${colors.stroke}`,
          "&.Mui-selected": {
            color: "#fff",
            background: colors.rowSelected,
            textShadow: `0 0 10px ${colors.cyanSoft}`,
          },
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          backgroundColor: colors.cyan,
          boxShadow: `0 0 14px ${colors.cyanSoft}`,
          bottom: '8px'
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          minHeight: 38,
          borderRadius: 0,
          background: "linear-gradient(90deg, rgba(0, 0, 0, 0.58), rgba(3, 21, 54, 0.46))",
          color: "#f2fbff",
        },
        notchedOutline: {
          borderColor: "rgba(151, 229, 255, 0.3)",
        },
        input: {
          paddingBlock: 8,
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: "rgba(219, 244, 255, 0.72)",
        },
      },
    },
    MuiCheckbox: {
      styleOverrides: {
        root: {
          color: colors.cyanSoft,
          "&.Mui-checked": {
            color: colors.cyan,
          },
        },
      },
    },
    MuiFormControlLabel: {
      styleOverrides: {
        root: {
          margin: 0,
          minHeight: 38,
          paddingInline: 4,
          borderBottom: `1px solid rgba(172, 232, 255, 0.12)`,
        },
        label: {
          fontSize: 14,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          padding: "9px 12px",
          borderColor: "rgba(172, 232, 255, 0.13)",
          backgroundClip: "padding-box",
        },
        head: {
          color: colors.cyan,
          background: "rgba(0, 0, 0, 0.42)",
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 0,
          border: `1px solid ${colors.stroke}`,
          background: "rgba(0, 0, 0, 0.32)",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        switchBase: {
          "&.Mui-checked": {
            color: colors.cyan,
          },
          "&.Mui-checked + .MuiSwitch-track": {
            backgroundColor: colors.cyan,
          },
        },
        track: {
          backgroundColor: "rgba(151, 229, 255, 0.26)",
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: "outlined",
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          minHeight: 38,
          paddingInline: 12,
          borderRadius: 0,
          borderColor: colors.strokeFaint,
          color: "rgba(241, 250, 255, 0.72)",
          background: "rgba(0, 0, 0, 0.38)",
          "&.Mui-selected": {
            color: "#fff",
            background: colors.rowSelected,
          },
        },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          border: `1px solid ${colors.strokeFaint}`,
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundImage: "none",
          background: "rgba(0, 8, 24, 0.96)",
        },
      },
    },
    MuiFab: {
      styleOverrides: {
        root: {
          borderRadius: 4,
        },
      },
    },
    MuiSnackbar: {
      styleOverrides: {
        root: {
          zIndex: 9999,
        },
      },
    },
    MuiSkeleton: {
      styleOverrides: {
        root: {
          backgroundColor: "rgba(130, 244, 255, 0.08)",
          "&::after": {
            background:
              "linear-gradient(90deg, transparent, rgba(130, 244, 255, 0.06), transparent)",
          },
        },
      },
    },
    MuiAvatar: {
      styleOverrides: {
        root: {
          background: "linear-gradient(145deg, rgba(17, 60, 120, 0.88), rgba(1, 9, 24, 0.92))",
          border: `1px solid ${colors.strokeFaint}`,
          fontSize: 12,
          fontFamily: fonts.display,
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: colors.strokeFaint,
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          borderRadius: 0,
          height: 3,
          backgroundColor: "rgba(130, 244, 255, 0.12)",
        },
        bar: {
          background: `linear-gradient(90deg, ${colors.cyan}, #63bfff)`,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          border: `1px solid ${colors.stroke}`,
          background: "linear-gradient(160deg, rgba(0, 20, 56, 0.98), rgba(0, 8, 24, 0.98))",
          backdropFilter: "blur(24px)",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          position: "relative",
          background: "linear-gradient(160deg, rgba(0, 18, 50, 0.94), rgba(0, 5, 18, 0.97))",
          border: `1px solid ${colors.stroke}`,
          borderRadius: 0,
          boxShadow: "0 2px 24px rgba(0, 0, 0, 0.55)",
          overflow: "hidden",
          "&::before": {
            content: '""',
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: 3,
            background: `linear-gradient(180deg, ${colors.cyan}, rgba(130, 244, 255, 0.15) 65%, transparent)`,
            zIndex: 1,
          },
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: "16px 20px",
          "&:last-child": {
            paddingBottom: 16,
          },
        },
      },
    },
    MuiCardHeader: {
      styleOverrides: {
        root: {
          padding: "10px 20px 8px",
          borderBottom: `1px solid ${colors.strokeFaint}`,
        },
        title: {
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1.2,
          textTransform: "uppercase" as const,
          color: colors.cyan,
          fontFamily: fonts.label,
        },
        action: {
          marginTop: 0,
          marginRight: -6,
          alignSelf: "center",
        },
      },
    },
    MuiList: {
      styleOverrides: {
        root: {
          padding: 0,
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          borderBottom: `1px solid ${colors.strokeFaint}`,
          paddingBottom: 12,
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          borderTop: `1px solid ${colors.strokeFaint}`,
          padding: "12px 16px",
        },
      },
    },
  },
});
