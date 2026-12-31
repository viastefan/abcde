export default {
  plugins: {
    "@tailwindcss/postcss": {},
    // Website bekommt nur ihren Teil von globals.css, lange Auswahl-Ketten werden gekürzt.
    "./scripts/website-css.cjs": {},
    // Eingebettete Bereiche der Android-App in unserem Blau, ohne etwas im Browser zu ändern.
    "./scripts/app-blau.cjs": {},
  },
};
