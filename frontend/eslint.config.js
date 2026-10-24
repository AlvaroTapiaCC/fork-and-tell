import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";

// MUI 9 dropped system props: <Stack alignItems="center"> no longer styles
// anything and the prop leaks into the DOM as an unknown attribute. Layout
// and typography values belong in `sx`.
const SYSTEM_PROPS = [
  "display", "overflow", "position", "top", "right", "bottom", "left", "zIndex",
  "flex", "flexBasis", "flexDirection", "flexGrow", "flexShrink", "flexWrap", "order",
  "alignItems", "alignContent", "alignSelf", "justifyContent", "justifyItems", "justifySelf",
  "gap", "rowGap", "columnGap",
  "width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight",
  "m", "mt", "mr", "mb", "ml", "mx", "my", "margin",
  "p", "pt", "pr", "pb", "pl", "px", "py", "padding",
  "bgcolor", "border", "borderRadius", "boxShadow",
  "textAlign", "fontWeight", "fontSize", "fontStyle", "fontFamily", "lineHeight",
  "letterSpacing", "textTransform", "whiteSpace",
];
const LAYOUT_COMPONENTS = ["Box", "Stack", "Typography", "Link"];

export default [
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z_]" }],
      "no-restricted-syntax": [
        "error",
        {
          selector: `JSXOpeningElement[name.name=/^(${LAYOUT_COMPONENTS.join("|")})$/] > JSXAttribute[name.name=/^(${SYSTEM_PROPS.join("|")})$/]`,
          message: "MUI 9 ignores system props; move this value into `sx`.",
        },
      ],
    },
  },
  {
    // A context module exports its provider, its hook and its status values
    // together; splitting them only to please fast refresh would scatter one
    // concept across files.
    files: ["src/contexts/**"],
    rules: {
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true, allowExportNames: ["useSession", "useFeedback", "SESSION_STATUS"] },
      ],
    },
  },
  {
    // The route table is configuration, not a component module.
    files: ["src/app/router.jsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    files: ["src/sw.js"],
    languageOptions: { globals: { ...globals.serviceworker } },
  },
  {
    files: ["vite.config.js", "eslint.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["tests/**"],
    languageOptions: { globals: { ...globals.node } },
  },
];
