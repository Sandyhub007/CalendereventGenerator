const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 8000);

loadEnv(path.join(root, ".env"));

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "POST" && url.pathname === "/api/create-notion-template") {
      await handleCreateNotionTemplate(req, res);
      return;
    }

    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed." });
      return;
    }

    serveStatic(url.pathname, res);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Unexpected server error." });
  }
});

server.listen(port, () => {
  console.log(`Planner server running at http://localhost:${port}`);
});

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...valueParts] = trimmed.split("=");
    const value = valueParts.join("=").trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function serveStatic(pathname, res) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(decodeURIComponent(requested)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(root, safePath);

  if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

async function handleCreateNotionTemplate(req, res) {
  const token = process.env.NOTION_TOKEN;
  const parentPageId = normalizeNotionId(process.env.NOTION_PARENT_PAGE_ID || "");

  if (!token || !parentPageId) {
    sendJson(res, 400, {
      error: "Missing NOTION_TOKEN or NOTION_PARENT_PAGE_ID in .env. Add them, share the parent page with your integration, then restart the server.",
    });
    return;
  }

  const payload = await readJson(req);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const title = String(payload.title || "Daily Routine").slice(0, 120);
  const rawNotes = String(payload.rawNotes || "");
  const settings = payload.settings || {};
  const blocks = buildNotionBlocks({ tasks, rawNotes, settings });
  const timeout = AbortSignal.timeout(15000);

  let notionResponse;
  try {
    notionResponse = await fetch("https://api.notion.com/v1/pages", {
      method: "POST",
      signal: timeout,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Notion-Version": "2022-06-28",
      },
      body: JSON.stringify({
        parent: { type: "page_id", page_id: parentPageId },
        icon: { type: "emoji", emoji: "🌿" },
        cover: {
          type: "external",
          external: {
            url: "https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1800&q=80",
          },
        },
        properties: {
          title: {
            title: [{ text: { content: title } }],
          },
        },
        children: blocks.slice(0, 100),
      }),
    });
  } catch (error) {
    const message =
      error.name === "TimeoutError" || error.name === "AbortError"
        ? "Notion API request timed out. Check internet access, token, and parent page sharing, or use Download MD/CSV."
        : `Could not reach Notion API: ${error.message}`;
    sendJson(res, 504, { error: message });
    return;
  }

  const data = await notionResponse.json();

  if (!notionResponse.ok) {
    sendJson(res, notionResponse.status, {
      error: data.message || "Notion rejected the request.",
      details: data,
    });
    return;
  }

  sendJson(res, 200, { id: data.id, url: data.url });
}

function buildNotionBlocks({ tasks, rawNotes, settings }) {
  const deepTasks = tasks.filter((task) => task.type === "deep");
  const quickTasks = tasks.filter((task) => task.type === "quick");
  const errands = tasks.filter((task) => task.type === "errand");
  const priorities = tasks.filter((task) => task.urgent).concat(deepTasks).slice(0, 3);
  const totalMinutes = tasks.reduce((sum, task) => sum + Number(task.minutes || 0), 0);
  const plannedHours = Math.round((totalMinutes / 60) * 10) / 10;

  return [
    callout(
      `Today has ${tasks.length} planned tasks, ${plannedHours} focused hours, and a clear finish line.`,
      "✨",
      "green_background",
    ),
    heading(2, "Morning Dashboard", "green"),
    paragraph(`Energy window: ${titleCase(settings.energy || "morning")} | Start: ${settings.start || "--"} | End: ${settings.end || "--"}`),
    todo("Mood check"),
    todo("One thing that would make today successful"),
    divider(),
    heading(2, "Top 3 Priorities", "red"),
    ...taskTodos(priorities.length ? priorities : tasks.slice(0, 3)),
    divider(),
    heading(2, "Time-Blocked Schedule", "blue"),
    ...tasks.map((task) => bullet(`${task.start}-${task.end} - ${task.title} (${task.type}${task.urgent ? ", urgent" : ""})`)),
    divider(),
    heading(2, "Deep Work", "purple"),
    ...(deepTasks.length ? taskTodos(deepTasks) : [todo("Add one meaningful focus block")]),
    heading(2, "Quick Wins", "green"),
    ...(quickTasks.length ? taskTodos(quickTasks) : [todo("Add one quick task")]),
    heading(2, "Errands and Admin", "yellow"),
    ...(errands.length ? taskTodos(errands) : [todo("Add calls, payments, shopping, or admin tasks")]),
    divider(),
    heading(2, "Notes Inbox", "gray"),
    ...rawNotesToBlocks(rawNotes),
    divider(),
    heading(2, "Evening Reset", "orange"),
    todo("Clear desk or room for 10 minutes"),
    todo("Move unfinished tasks to tomorrow"),
    todo("Pick tomorrow's first task"),
    heading(2, "Reflection", "blue"),
    paragraph("What went well?"),
    paragraph("What felt heavy?"),
    paragraph("What should I change tomorrow?"),
  ];
}

function rawNotesToBlocks(rawNotes) {
  const lines = rawNotes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20);

  return lines.length ? lines.map((line) => bullet(line)) : [paragraph("No raw notes were provided.")];
}

function taskTodos(tasks) {
  return tasks.map((task) => todo(`${task.title} (${task.minutes} min)${task.urgent ? " - Priority" : ""}`));
}

function richText(content, annotations = {}) {
  return [
    {
      type: "text",
      text: { content: String(content).slice(0, 2000) },
      annotations,
    },
  ];
}

function heading(level, content, color = "default") {
  const type = `heading_${level}`;
  return {
    object: "block",
    type,
    [type]: {
      rich_text: richText(content, { bold: true }),
      color,
    },
  };
}

function paragraph(content) {
  return {
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: richText(content),
      color: "default",
    },
  };
}

function callout(content, emoji, color) {
  return {
    object: "block",
    type: "callout",
    callout: {
      rich_text: richText(content, { bold: true }),
      icon: { type: "emoji", emoji },
      color,
    },
  };
}

function todo(content) {
  return {
    object: "block",
    type: "to_do",
    to_do: {
      rich_text: richText(content),
      checked: false,
      color: "default",
    },
  };
}

function bullet(content) {
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: richText(content),
      color: "default",
    },
  };
}

function divider() {
  return {
    object: "block",
    type: "divider",
    divider: {},
  };
}

function titleCase(value) {
  return String(value).replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeNotionId(value) {
  return value.replace(/-/g, "").trim();
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
