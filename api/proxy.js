const STORES = {
  schaefer: "https://schaefer-and-companions.art",
  harding: "https://hardingwatch.com",
  whitestar: "https://whitestar-watch.com",
};

function rewriteHtml(html, storeKey, origin, proxyOrigin) {
  const prefix = `${proxyOrigin}/api/proxy?store=${storeKey}&path=`;

  return html
    .replace(
      /<head([^>]*)>/i,
      `<head$1><base href="${origin}/">`
    )
    .replace(
      /(href|src|action)=["']\/(?!\/)([^"']*)["']/gi,
      (_, attr, path) =>
        `${attr}="${prefix}${encodeURIComponent(`/${path}`)}"`
    );
}

module.exports = async function handler(req, res) {
  const { store, path = "/" } = req.query;

  if (!store || !STORES[store]) {
    res.status(400).send("Boutique inconnue.");
    return;
  }

  const origin = STORES[store];
  const cleanPath = String(path).startsWith("/")
    ? String(path)
    : `/${path}`;

  const targetUrl = new URL(cleanPath, origin);

  try {
    const upstream = await fetch(targetUrl, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36",
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      },
      redirect: "follow",
    });

    const contentType =
      upstream.headers.get("content-type") || "text/plain";

    res.status(upstream.status);

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, s-maxage=60");

    if (!contentType.includes("text/html")) {
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.send(buffer);
      return;
    }

    const html = await upstream.text();
    const proxyOrigin = `https://${req.headers.host}`;

    const rewritten = rewriteHtml(
      html,
      store,
      origin,
      proxyOrigin
    );

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.removeHeader("X-Frame-Options");
    res.removeHeader("Content-Security-Policy");
    res.send(rewritten);
  } catch (error) {
    res.status(502).send(`Erreur proxy : ${error.message}`);
  }
};
