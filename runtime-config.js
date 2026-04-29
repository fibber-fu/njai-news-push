window.NEURAL_JUNCTION_CONFIG = Object.assign(
  {
    brandName: "Neural Junction",
    publicSite: "https://njai.tech",
    publicApiBase: "https://api.njai.tech",
    apiBase:
      /^(127\.0\.0\.1|localhost)$/i.test(window.location.hostname || "") ||
      /^192\.168\./.test(window.location.hostname || "")
        ? "http://127.0.0.1:8787"
        : "https://api.njai.tech",
  },
  window.NEURAL_JUNCTION_CONFIG || {},
);
