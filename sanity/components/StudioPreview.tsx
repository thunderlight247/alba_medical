"use client";

import type { ReactNode } from "react";
import type { UserViewComponent } from "sanity/structure";
import BlogBody from "@/components/BlogBody";
import { formatDate } from "@/lib/format";
import { urlFor } from "@/sanity/lib/image";

/** Visual block style previews inside Sanity Studio so headings and callouts match the live site. */
export function StudioH2Style({ children }: { children: ReactNode }) {
  return (
    <span className="block pt-2 font-sans text-2xl font-bold tracking-tight">
      {children}
    </span>
  );
}

export function StudioH3Style({ children }: { children: ReactNode }) {
  return (
    <span className="block pt-1 font-sans text-xl font-bold tracking-tight">
      {children}
    </span>
  );
}

export function StudioQuoteStyle({ children }: { children: ReactNode }) {
  return (
    <span className="block rounded-xl border-l-4 border-teal-600 bg-teal-50 px-4 py-3 font-sans text-sm leading-relaxed text-slate-900">
      {children}
    </span>
  );
}

type DraftPost = {
  title?: string;
  excerpt?: string;
  publishedAt?: string;
  mainImage?: { asset?: { _ref?: string }; alt?: string };
  body?: unknown[];
};

/** Side-by-side live website preview tab inside Sanity Studio for article documents. */
export const PostPreviewPane: UserViewComponent = ({ document }) => {
  const doc = (document?.displayed ?? {}) as DraftPost;

  let coverUrl: string | null = null;
  if (doc.mainImage?.asset?._ref) {
    try {
      coverUrl = urlFor(doc.mainImage).width(1600).height(900).url();
    } catch {
      coverUrl = null;
    }
  }

  const isScheduledFuture =
    doc.publishedAt ? new Date(doc.publishedAt).getTime() > Date.now() : false;

  return (
    <div className="min-h-full bg-slate-50 px-5 py-8 text-slate-800 antialiased sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-2.5 text-xs text-teal-900">
          <span className="font-semibold">Live Website Preview (matches /blog layout)</span>
          {isScheduledFuture && doc.publishedAt ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">
              Scheduled for {formatDate(doc.publishedAt)}
            </span>
          ) : null}
        </div>

        <article>
          <header>
            {doc.publishedAt ? (
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700">
                {formatDate(doc.publishedAt)}
              </p>
            ) : null}
            <h1 className="mt-3 text-balance text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[2.4rem]">
              {doc.title || "Untitled article"}
            </h1>
            {doc.excerpt ? (
              <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">{doc.excerpt}</p>
            ) : null}
          </header>

          {coverUrl ? (
            <div className="mt-8 aspect-video w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverUrl}
                alt={doc.mainImage?.alt || doc.title || "Article cover image"}
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}

          {Array.isArray(doc.body) && doc.body.length > 0 ? (
            <div className="mt-2">
              <BlogBody body={doc.body} />
            </div>
          ) : (
            <p className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Start writing in the Editor tab to preview headings, paragraphs, lists, and teal quote callouts here.
            </p>
          )}
        </article>
      </div>
    </div>
  );
};
