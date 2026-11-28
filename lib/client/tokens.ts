export const DESIGN_TOKENS = {
  colors: {
    bg: "#FAF7F2",
    surface: "#FFFFFF",
    ink: "#111111",
    navy: "#11131C",
    pink: "#FF4D8D",
    pinkHover: "#FF337D",
    yellow: "#FFE548",
    pastelLavender: "#E5DEFF",
    pastelPeach: "#FDE2C8",
    pastelPink: "#FCDCE8",
    pastelMint: "#D1F2DF",
  },
  borderWidth: "3px",
  shadowOffset: "4px",
} as const;

export const PASTEL_FILLS = [
  "bg-pastel-lavender",
  "bg-pastel-peach",
  "bg-pastel-pink",
  "bg-pastel-mint",
] as const;

export function getPastelFill(index: number): string {
  return PASTEL_FILLS[index % PASTEL_FILLS.length];
}
