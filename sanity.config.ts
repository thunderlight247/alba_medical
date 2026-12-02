import { visionTool } from "@sanity/vision";
import { defineConfig } from "sanity";
import { structureTool, type DefaultDocumentNodeResolver } from "sanity/structure";
import { PostPreviewPane } from "./sanity/components/StudioPreview";
import { apiVersion, dataset, projectId } from "./sanity/env";
import { schema } from "./sanity/schema";

const defaultDocumentNode: DefaultDocumentNodeResolver = (S, { schemaType }) => {
  if (schemaType === "post") {
    return S.document().views([
      S.view.form().title("Editor"),
      S.view.component(PostPreviewPane).title("Website Preview"),
    ]);
  }
  return S.document().views([S.view.form()]);
};

export default defineConfig({
  name: "alba-medical",
  title: "Alba Medical — Articles",
  basePath: "/studio",
  projectId: projectId || "unconfigured",
  dataset,
  schema,
  plugins: [structureTool({ defaultDocumentNode }), visionTool({ defaultApiVersion: apiVersion })],
});
