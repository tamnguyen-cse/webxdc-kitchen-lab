import { Line } from "@/ui";

/* App-specific 24 px line icons matching Kitchen Lab's domain (pot, leaf, calendar, cutlery, chart). */

export const RecipesIcon = () => (
  <Line>
    <path d="M4 10.5h16v5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 15.5z" />
    <path d="M2.5 10.5h19M9 4v3.5M12 3v4.5M15 4v3.5" />
  </Line>
);

export const IngredientsIcon = () => (
  <Line>
    <path d="M5 19.5C5 11 10 4.5 20 4.5c0 10-6.5 15-15 15z" />
    <path d="M5 19.5l8-8" />
  </Line>
);

export const MealPlanIcon = () => (
  <Line>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5M8 13.5h3M8 17h6" />
  </Line>
);

export const MealLogIcon = () => (
  <Line>
    <path d="M7 3v5a2 2 0 0 0 4 0V3M9 3v18" />
    <path d="M17 21V3c-1.7 1.2-2.5 3.6-2.5 6.5V13H17" />
  </Line>
);

export const AnalyticsIcon = () => (
  <Line>
    <path d="M4 19.5h16" />
    <rect x="5.5" y="11.5" width="3" height="8" rx="1" />
    <rect x="10.5" y="6.5" width="3" height="13" rx="1" />
    <rect x="15.5" y="9" width="3" height="10.5" rx="1" />
  </Line>
);

export const StarIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width={20}
    height={20}
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3.5l2.65 5.38 5.93.86-4.29 4.18 1.01 5.9L12 17.03l-5.3 2.79 1.01-5.9-4.29-4.18 5.93-.86z" />
  </svg>
);

export const BoxIcon = () => (
  <Line>
    <path d="M4 7.5 12 4l8 3.5v9L12 20l-8-3.5z" />
    <path d="M4 7.5 12 11l8-3.5M12 11v9" />
  </Line>
);

export const BackupIcon = () => (
  <Line>
    <path d="M12 15V4M8 8l4-4 4 4" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const RestoreIcon = () => (
  <Line>
    <path d="M12 4v11M8 11l4 4 4-4" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </Line>
);

export const HelpIcon = () => (
  <Line>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 0 1 4.6 1.3c0 1.4-2.1 1.8-2.1 3.2" />
    <path d="M12 17.5h.01" />
  </Line>
);

export const RefreshIcon = () => (
  <Line>
    <path d="M20 12a8 8 0 1 1-2.3-5.6L20 8.5" />
    <path d="M20 4v4.5h-4.5" />
  </Line>
);
