const { defineConfig, globalIgnores } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

module.exports = defineConfig([
  globalIgnores(["dist/**", ".expo/**", "ios/**", "android/**"]),
  expo,
  {
    ignores: ["src/ui/icons.ts"],
    rules: { "no-restricted-imports": ["error", { paths: [{ name: "lucide-react-native", message: "Add the icon to src/ui/icons.ts and import it from there." }] }] },
  },
  {
    // expo-notifications re-exports its enums in a way this rule can't follow; TypeScript checks them.
    files: ["src/lib/push.ts"],
    rules: { "import/namespace": "off" },
  },
]);
