import { defineArrayMember, defineField, defineType } from "sanity";
import { StudioH2Style, StudioH3Style, StudioQuoteStyle } from "../components/StudioPreview";

/** Article body: headings, lists, quotes, links and captioned images. */
export const blockContent = defineType({
  name: "blockContent",
  title: "Article body",
  type: "array",
  of: [
    defineArrayMember({
      type: "block",
      styles: [
        { title: "Normal", value: "normal" },
        { title: "Heading", value: "h2", component: StudioH2Style },
        { title: "Subheading", value: "h3", component: StudioH3Style },
        { title: "Quote", value: "blockquote", component: StudioQuoteStyle },
      ],
      lists: [
        { title: "Bulleted list", value: "bullet" },
        { title: "Numbered list", value: "number" },
      ],
      marks: {
        decorators: [
          { title: "Strong", value: "strong" },
          { title: "Emphasis", value: "em" },
        ],
        annotations: [
          defineField({
            name: "link",
            title: "Link",
            type: "object",
            fields: [
              defineField({
                name: "href",
                title: "URL",
                type: "url",
                validation: (Rule) =>
                  Rule.required().uri({ scheme: ["http", "https", "mailto", "tel"] }),
              }),
            ],
          }),
        ],
      },
    }),
    defineArrayMember({
      type: "image",
      name: "image",
      title: "Image",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Alternative text",
          type: "string",
          validation: (Rule) =>
            Rule.warning("Alternative text helps visually impaired readers and SEO."),
        }),
      ],
    }),
  ],
});
