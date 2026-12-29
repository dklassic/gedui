// The app fetches complete files, verifies their bytes and seeks locally via blob URLs.
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const match = /^\/media\/([a-f0-9]{64}\.mp4)$/.exec(path);
    if (!match) return new Response(null, { status: 404 });
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const head = request.method === "HEAD";
    const clip = head ? await env.CLIPS.head(match[1]) : await env.CLIPS.get(match[1]);
    if (!clip) return new Response(null, { status: 404 });
    return new Response(head ? null : clip.body, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(clip.size),
        ETag: clip.httpEtag,
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  },
};
