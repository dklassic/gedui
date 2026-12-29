import media from "./media.mjs";

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/media/")) return media.fetch(request, env);

    // Keep the original HTML available for service worker installs and backup exports.
    const mode = request.headers.get("Sec-Fetch-Mode");
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      (url.pathname === "/" || url.pathname === "/index.html") &&
      (!mode || mode === "navigate") &&
      url.searchParams.get("legacy") !== "1"
    ) {
      return new Response(null, {
        status: 307,
        headers: {
          Location: "https://gedui.chosenconcept.workers.dev/" + url.search,
          "Cache-Control": "no-store",
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
