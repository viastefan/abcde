export default {
  plugins: {
    "@tailwindcss/postcss": {},
    // Website bekommt nur ihren Teil von globals.css, lange Auswahl-Ketten werden gekürzt.
    "./scripts/website-css.cjs": {},
  },
};
