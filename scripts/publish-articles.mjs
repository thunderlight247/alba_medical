/**
 * Automated Article Publisher for Alba Medical Diagnostic Centre
 *
 * Usage:
 *   node scripts/publish-articles.mjs [--dry-run] [--draft | --publish] [--schedule <ISO>] [--image <path>] [--alt <text>] <article.md...>
 *
 * Safety default: uploads as a Sanity Draft (`drafts.post-<slug>`) unless `--publish` or `--schedule` is passed.
 *
 * Environment variables (loaded automatically from .env.local / .env if present):
 *   SANITY_API_WRITE_TOKEN (from sanity.io/manage -> API -> Tokens -> Editor/Write)
 *   NEXT_PUBLIC_SANITY_PROJECT_ID
 *   NEXT_PUBLIC_SANITY_DATASET (default: "production")
 */

import { createClient } from "@sanity/client";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import crypto from "node:crypto";

function generateKey() {
  return crypto.randomBytes(6).toString("hex");
}

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Parses inline markdown (**bold**, *italic*, ***both***) into Sanity PortableText spans.
 */
function parseInlineMarks(text) {
  const spans = [];
  const tokenRegex = /(\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      spans.push({
        _key: generateKey(),
        _type: "span",
        marks: [],
        text: text.slice(lastIndex, match.index),
      });
    }

    if (match[2]) {
      spans.push({ _key: generateKey(), _type: "span", marks: ["strong", "em"], text: match[2] });
    } else if (match[3]) {
      spans.push({ _key: generateKey(), _type: "span", marks: ["strong"], text: match[3] });
    } else if (match[4]) {
      spans.push({ _key: generateKey(), _type: "span", marks: ["em"], text: match[4] });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    spans.push({ _key: generateKey(), _type: "span", marks: [], text: text.slice(lastIndex) });
  }

  if (spans.length === 0) {
    spans.push({ _key: generateKey(), _type: "span", marks: [], text });
  }

  return spans;
}

function makeBlock(style, text, extra = {}) {
  return {
    _key: generateKey(),
    _type: "block",
    style,
    markDefs: [],
    children: parseInlineMarks(text),
    ...extra,
  };
}

/**
 * Converts standard Markdown text into Sanity PortableText blockContent array.
 */
function markdownToPortableText(markdown) {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];
  let pendingListItem = null;
  let quoteLines = [];

  const flushList = () => {
    if (pendingListItem) {
      blocks.push(
        makeBlock("normal", pendingListItem.text, {
          listItem: pendingListItem.type,
          level: 1,
        }),
      );
      pendingListItem = null;
    }
  };

  const flushQuote = () => {
    if (quoteLines.length > 0) {
      blocks.push(makeBlock("blockquote", quoteLines.join("\n")));
      quoteLines = [];
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();

    if (!trimmed || trimmed === "---" || trimmed === "***") {
      flushList();
      flushQuote();
      continue;
    }

    if (trimmed.startsWith(">")) {
      flushList();
      const cleaned = trimmed.replace(/^>\s*/, "").trim();
      if (!cleaned || cleaned === "[!NOTE]" || cleaned === "[!TIP]" || cleaned === "[!IMPORTANT]") {
        continue;
      }
      quoteLines.push(cleaned);
      continue;
    }

    flushQuote();

    if (trimmed.startsWith("#### ") || trimmed.startsWith("### ")) {
      flushList();
      blocks.push(makeBlock("h3", trimmed.replace(/^#{3,4}\s+/, "")));
      continue;
    }

    if (trimmed.startsWith("## ")) {
      flushList();
      blocks.push(makeBlock("h2", trimmed.replace(/^##\s+/, "")));
      continue;
    }

    if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
      flushList();
      pendingListItem = { type: "bullet", text: trimmed.replace(/^[\*\-]\s+/, "") };
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      flushList();
      pendingListItem = { type: "number", text: numMatch[2] };
      continue;
    }

    if (pendingListItem && /^\s{2,}/.test(raw)) {
      pendingListItem.text = `${pendingListItem.text} ${trimmed}`;
      continue;
    }

    flushList();
    blocks.push(makeBlock("normal", trimmed));
  }

  flushList();
  flushQuote();

  return blocks;
}

/**
 * Extracts metadata (Title, Slug, Excerpt, Category, Body) from an article markdown file.
 */
function parseArticleFile(filePath) {
  const content = readFileSync(filePath, "utf-8");

  const titleMatch = content.match(/^#\s+(.+)$/m) || content.match(/\*\*Title:\*\*\s*(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : "Untitled Article";

  const slugMatch = content.match(/\*\*Slug:\*\*\s*`?([a-z0-9-]+)`?/) || content.match(/`([a-z0-9-]+)`/);
  const slug = slugMatch ? slugMatch[1] : slugify(title);

  const excerptMatch =
    content.match(/\*\*Excerpt \/ Meta Description:\*\*\s*(.+)$/m) ||
    content.match(/\*\*Excerpt:\*\*\s*(.+)$/m);
  const excerpt = excerptMatch
    ? excerptMatch[1].trim()
    : "Clinical health insights from Alba Medical Diagnostic Centre, Bolgatanga.";

  const categoryMatch = content.match(/\*\*Category:\*\*\s*(.+)$/m);
  const category = categoryMatch ? categoryMatch[1].trim() : null;

  const bodySplit = content.split(/##\s+Article Body/i);
  const bodyMarkdown = bodySplit.length > 1 ? bodySplit[1] : content;

  return {
    title,
    slug,
    excerpt,
    category,
    body: markdownToPortableText(bodyMarkdown),
  };
}

async function ensureAuthor(client) {
  const authorId = "author-alba-clinical-team";
  await client.createIfNotExists({
    _id: authorId,
    _type: "author",
    name: "Alba Medical Clinical Team",
    role: "Medical Laboratory & Diagnostic Imaging Team",
    bio: "Clinical laboratory scientists and sonographers at Alba Medical Diagnostic Centre, Bolgatanga.",
  });
  return authorId;
}

async function ensureCategory(client, categoryTitle) {
  // Reuse an existing category with the same title (e.g. ones created in Studio with UUID ids)
  const existingId = await client.fetch(
    `*[_type == "category" && lower(title) == $t && !(_id in path("drafts.**"))][0]._id`,
    { t: categoryTitle.trim().toLowerCase() },
  );
  if (existingId) return existingId;
  const catId = `category-${slugify(categoryTitle)}`;
  await client.createIfNotExists({
    _id: catId,
    _type: "category",
    title: categoryTitle,
  });
  return catId;
}

async function uploadCoverImage(client, imagePath, altText) {
  const resolved = resolve(process.cwd(), imagePath);
  if (!existsSync(resolved)) {
    throw new Error(`Cover image not found at ${resolved}`);
  }
  const asset = await client.assets.upload("image", createReadStream(resolved), {
    filename: basename(resolved),
  });
  return {
    _type: "image",
    alt: altText,
    asset: { _type: "reference", _ref: asset._id },
  };
}

function parseCliArgs(argv) {
  let dryRun = false;
  let publishMode = "draft"; // Safe default: never publish live without --publish or --schedule
  let scheduleIso = null;
  let imagePath = null;
  let altText = null;
  const files = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--draft") publishMode = "draft";
    else if (arg === "--publish") publishMode = "publish";
    else if (arg === "--schedule") {
      publishMode = "publish";
      scheduleIso = argv[++i];
    } else if (arg === "--image") {
      imagePath = argv[++i];
    } else if (arg === "--alt") {
      altText = argv[++i];
    } else {
      files.push(arg);
    }
  }

  return { dryRun, publishMode, scheduleIso, imagePath, altText, files };
}

async function main() {
  loadEnvFile(resolve(process.cwd(), ".env.local"));
  loadEnvFile(resolve(process.cwd(), ".env"));

  const { dryRun, publishMode, scheduleIso, imagePath, altText, files } = parseCliArgs(process.argv.slice(2));

  if (files.length === 0) {
    console.log(`
Alba Medical Sanity Publishing Script

Usage:
  node scripts/publish-articles.mjs [--dry-run] [--draft | --publish] [--schedule <ISO>] [--image <path>] [--alt <text>] <article.md...>
    `);
    process.exit(0);
  }

  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim();
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET?.trim() || "production";
  const token = process.env.SANITY_API_WRITE_TOKEN?.trim() || process.env.SANITY_AUTH_TOKEN?.trim();

  if (!dryRun && (!projectId || !token)) {
    console.error("Missing NEXT_PUBLIC_SANITY_PROJECT_ID or SANITY_API_WRITE_TOKEN in environment or .env.local.");
    process.exit(1);
  }

  const client = dryRun
    ? null
    : createClient({
        projectId,
        dataset,
        apiVersion: "2024-10-01",
        token,
        useCdn: false,
      });

  const authorId = client ? await ensureAuthor(client) : null;

  for (const targetFile of files) {
    const resolvedPath = resolve(process.cwd(), targetFile);
    if (!existsSync(resolvedPath)) {
      console.error(`Error: File not found at ${resolvedPath}`);
      process.exit(1);
    }

    const article = parseArticleFile(resolvedPath);
    const publishedAt = scheduleIso ? new Date(scheduleIso).toISOString() : new Date().toISOString();
    const baseId = `post-${article.slug}`;
    const docId = publishMode === "draft" ? `drafts.${baseId}` : baseId;

    console.log(`\nParsed: ${article.title}`);
    console.log(`  Doc ID:   ${docId} (${publishMode})`);
    console.log(`  Publish:  ${publishedAt}`);
    console.log(`  Category: ${article.category || "(none)"}`);
    console.log(`  Blocks:   ${article.body.length}`);

    if (dryRun) continue;

    const categoryIds = article.category ? [await ensureCategory(client, article.category)] : [];
    const mainImage = imagePath ? await uploadCoverImage(client, imagePath, altText || article.title) : undefined;

    const doc = {
      _type: "post",
      _id: docId,
      title: article.title,
      slug: { _type: "slug", current: article.slug },
      excerpt: article.excerpt,
      publishedAt,
      author: { _type: "reference", _ref: authorId },
      ...(mainImage ? { mainImage } : {}),
      ...(categoryIds.length > 0
        ? {
            categories: categoryIds.map((id) => ({
              _key: generateKey(),
              _type: "reference",
              _ref: id,
            })),
          }
        : {}),
      body: article.body,
    };

    const result = await client.createOrReplace(doc);
    console.log(`  ✓ Saved! ID: ${result._id}`);
    console.log(`  ✓ URL: https://albamedicaldiagnostics.com/blog/${article.slug}`);
  }
}

main().catch((err) => {
  console.error("Publishing error:", err);
  process.exit(1);
});
