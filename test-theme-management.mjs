import test from "node:test";
import assert from "node:assert";

const DEFAULT_THEME_TOKENS = Object.freeze({
  primary: "#00a884",
  primaryHover: "#008f6e",
  bg: "#0b141a",
  surface: "#111b21",
  card: "#202c33",
  cardHover: "#2a3942",
  textPrimary: "#e9edef",
  textMuted: "#8696a0",
  textFaint: "#667781",
  bubbleOut: "#005c4b",
  bubbleIn: "#202c33",
  line: "#222d34",
  link: "#53bdeb",
  success: "#00a884",
  warning: "#ffd279",
  danger: "#ea4335",
  info: "#53bdeb"
});

function isValidHexColor(color) {
  return typeof color === "string" && /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color.trim());
}

function normalizeThemeTokens(rawTheme = {}) {
  const result = { ...DEFAULT_THEME_TOKENS };
  if (!rawTheme || typeof rawTheme !== "object") return result;
  for (const [key, defaultVal] of Object.entries(DEFAULT_THEME_TOKENS)) {
    if (rawTheme[key] && isValidHexColor(rawTheme[key])) {
      result[key] = rawTheme[key].trim().toLowerCase();
    }
  }
  return result;
}

test("Theme Tokens Normalization & Default Verification", () => {
  const defaults = normalizeThemeTokens({});
  assert.strictEqual(defaults.primary, "#00a884");
  assert.strictEqual(defaults.bg, "#0b141a");
  assert.strictEqual(defaults.textPrimary, "#e9edef");
});

test("Custom HEX Theme Validation & Overrides", () => {
  const custom = normalizeThemeTokens({
    primary: "#FF5722",
    bg: "#121212",
    invalidColor: "not-a-hex"
  });

  assert.strictEqual(custom.primary, "#ff5722");
  assert.strictEqual(custom.bg, "#121212");
  assert.strictEqual(custom.surface, "#111b21", "Unset tokens must retain default values");
});

test("Theme Reset to Default Action Simulation", () => {
  let activeTheme = normalizeThemeTokens({ primary: "#FF5722", bg: "#000000" });
  assert.strictEqual(activeTheme.primary, "#ff5722");

  // Admin triggers Reset to Default
  activeTheme = normalizeThemeTokens({});
  assert.strictEqual(activeTheme.primary, "#00a884");
  assert.strictEqual(activeTheme.bg, "#0b141a");
  assert.deepStrictEqual(activeTheme, DEFAULT_THEME_TOKENS);
});
