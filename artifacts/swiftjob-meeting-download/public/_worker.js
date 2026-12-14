function redirectToAsset(url, filename) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: new URL(`/${filename}`, url).toString(),
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/") {
      const userAgent = request.headers.get("user-agent") || "";
      if (/Android/i.test(userAgent)) {
        return redirectToAsset(url, "SwiftJob-Meeting.apk");
      }
      if (/Windows NT/i.test(userAgent)) {
        return redirectToAsset(url, "SwiftJob-Meeting-Setup.exe");
      }
    }

    const response = await env.ASSETS.fetch(request);
    if (url.pathname !== "/") return response;

    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};

