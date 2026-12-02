/* Tailwind 设计令牌：与 style.css 的 CSS 变量保持一致 */
tailwind.config = {
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        paper: "#FCFAF5",
        "paper-2": "#F7F3EA",
        card: "#FFFFFF",
        line: "#E9E3D6",
        "line-2": "#F1ECE2",
        ink: "#2E2B26",
        "ink-2": "#4A463E",
        "ink-3": "#6E6A61",
        "ink-4": "#8F8A7F",
        sage: "#7C8C72",
        "sage-deep": "#5F7057",
        "sage-soft": "#EDF0E8",
        clay: "#A97F6E",
        slate: "#7C8FA1",
        sand: "#C0A87F",
      },
      fontFamily: {
        wenkai: ['"LXGW WenKai"', '"Kaiti SC"', '"STKaiti"', "serif"],
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "PingFang SC",
          "Hiragino Sans GB",
          "Noto Sans SC",
          "Microsoft YaHei",
          "sans-serif",
        ],
      },
      maxWidth: {
        content: "1180px",
        reading: "860px",
      },
    },
  },
};
