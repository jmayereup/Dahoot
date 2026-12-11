// pocketbase/pb_hooks/og_share.pb.js

routerAdd("GET", "/api/dahoot/og", (e) => {
    const escapeHtml = (str) => {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    };

    const query = e.request.url.query();
    const vocabId = (query.get("vocab") || "").trim();
    const quizId = (query.get("quiz") || "").trim();

    const proto = (e.request.header.get("X-Forwarded-Proto") || "https").split(",")[0].trim();
    const host = (e.request.header.get("X-Forwarded-Host") || "").split(",")[0].trim() || "dahoot.teacherjake.com";
    const origin = `${proto}://${host}`;

    let title = "Dahoot — Real-time Quiz Platform";
    let description = "Dahoot is a beautiful, real-time interactive quiz platform designed for students and teachers to learn collaboratively.";
    const image = `${origin}/logo.png`;
    let url = `${origin}/`;

    if (vocabId) {
        url = `${origin}/?vocab=${encodeURIComponent(vocabId)}`;
        try {
            const record = $app.findRecordById("dahoot_vocab_lists", vocabId);
            if (record) {
                const recordTitle = String(record.get("title") || "").trim();
                const recordDesc = String(record.get("description") || "").trim();
                const language = String(record.get("language") || "").trim();
                const cefr = String(record.get("cefr_level") || "").trim();

                let rawEntries = record.get("entries");
                if (typeof rawEntries === "string") {
                    try {
                        rawEntries = JSON.parse(rawEntries);
                    } catch {
                        rawEntries = [];
                    }
                }
                const count = Array.isArray(rawEntries) ? rawEntries.length : 0;

                if (recordTitle) {
                    title = `${recordTitle} — Dahoot Vocabulary`;
                }

                if (recordDesc) {
                    description = count > 0 && recordDesc.length < 140
                        ? `${recordDesc} (${count} ${count === 1 ? "term" : "terms"})`
                        : recordDesc;
                } else {
                    const langPart = language ? `${language} ` : "";
                    const cefrPart = cefr ? ` (${cefr})` : "";
                    const countPart = count > 0 ? `${count} ` : "";
                    description = `Practice ${countPart}${langPart}vocabulary terms${cefrPart} with flashcards, match, quiz, and typing on Dahoot.`;
                }
            }
        } catch {
            // Fall back to default metadata if record is not found
        }
    } else if (quizId) {
        url = `${origin}/?quiz=${encodeURIComponent(quizId)}`;
        try {
            const record = $app.findRecordById("dahoot_games", quizId);
            if (record) {
                const recordTitle = String(record.get("title") || "").trim();
                const recordDesc = String(record.get("description") || "").trim();
                const language = String(record.get("language") || "").trim();
                const subject = String(record.get("subject") || "").trim();

                if (recordTitle) {
                    title = `${recordTitle} — Dahoot Quiz`;
                }

                if (recordDesc) {
                    description = recordDesc;
                } else {
                    const topic = subject || language || "";
                    description = `Play this interactive ${topic ? `${topic} ` : ""}quiz on Dahoot.`;
                }
            }
        } catch {
            // Fall back to default metadata if record is not found
        }
    }

    const safeTitle = escapeHtml(title);
    const safeDesc = escapeHtml(description);
    const safeImage = escapeHtml(image);
    const safeUrl = escapeHtml(url);

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Dahoot" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />
  </head>
  <body>
    <h1>${safeTitle}</h1>
    <p>${safeDesc}</p>
  </body>
</html>`;

    return e.html(200, html);
});
