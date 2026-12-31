// Colour tokens of the CapiTurtle design system (CAP-57). The design system board
// is the visual reference: these values are not indicative. No colour is written
// anywhere else in the app (enforced by ESLint outside theme/).

export type ColorScheme = 'light' | 'dark';

export interface ColorTokens {
  /** Screen background. */
  background: string;
  /** Cards, lists, fields. */
  surface: string;
  /** Selected or hovered item. */
  surfaceSelected: string;
  /** Borders and separators. */
  border: string;
  /**
   * Field borders. Equal to `border` for now: 1.4:1 in light and 1.3:1 in dark,
   * below the 3:1 CAP-59 asks for. A separate token so that CAP-59 changes one line.
   */
  fieldBorder: string;
  /** Main text and amounts. */
  textPrimary: string;
  /** Labels, dates, help. */
  textSecondary: string;
  /** Main button background, active period. */
  primary: string;
  /** Text on `primary`. */
  onPrimary: string;
  /** Charts and icons. Never for text in light mode (2.4:1 on the background). */
  accent: string;
  /** Gold text and links. */
  accentText: string;
  /** Rises only. */
  positive: string;
  /** Falls only. */
  negative: string;
  /** Alert text and icon, field errors (red is kept for falls). */
  warning: string;
  /** Alert background. */
  warningSurface: string;
  /** Veil behind a sheet or a dialog. */
  scrim: string;
  /** Keyboard focus ring. */
  focus: string;
}

export const lightColors: ColorTokens = {
  background: '#F7F4EE',
  surface: '#FFFFFF',
  surfaceSelected: '#FBF6EC',
  border: '#E2DCCF',
  fieldBorder: '#E2DCCF',
  textPrimary: '#0F2A44',
  textSecondary: '#5B6472',
  primary: '#0F2A44',
  onPrimary: '#F7F4EE',
  accent: '#C8963E',
  accentText: '#8A5E1A',
  positive: '#1F7A52',
  negative: '#B83A33',
  warning: '#8A5A00',
  warningSurface: '#FBF1DF',
  scrim: 'rgba(15,42,68,0.45)',
  focus: '#8A5E1A',
};

export const darkColors: ColorTokens = {
  background: '#0F1114',
  surface: '#181B20',
  surfaceSelected: '#21252B',
  border: '#2B2F36',
  fieldBorder: '#2B2F36',
  textPrimary: '#ECEDEF',
  textSecondary: '#A0A6B0',
  primary: '#E9EAEC',
  onPrimary: '#14171B',
  accent: '#D4A54A',
  accentText: '#DDB566',
  positive: '#4CB782',
  negative: '#EB7A72',
  warning: '#E6B25C',
  warningSurface: '#2A2519',
  scrim: 'rgba(0,0,0,0.65)',
  focus: '#D4A54A',
};

export interface DataPalettes {
  /** Allocation ring (CAP-78), in series order. */
  ring: readonly string[];
  /** World map (CAP-72), from "none" to the strongest level. */
  map: readonly string[];
}

export const lightDataPalettes: DataPalettes = {
  ring: ['#0F2A44', '#C8963E', '#4F7CAC', '#8C6D46', '#7A8CA3', '#B9A27A'],
  map: ['#E9E5DB', '#C9D6E2', '#9DB4CC', '#6A8DB1', '#3B6490', '#0F2A44'],
};

export const darkDataPalettes: DataPalettes = {
  ring: ['#D4A54A', '#7FA7D6', '#E4E1D8', '#A98256', '#6A7F99', '#8F95A0'],
  map: ['#2B2F36', '#3B4A5C', '#4F6A88', '#6C90B8', '#97B9DC', '#D6E6F5'],
};
