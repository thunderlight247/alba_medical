import { groq } from "next-sanity";

export const postsQuery = groq`*[_type == "post" && defined(slug.current) && (!defined(publishedAt) || publishedAt <= now())] | order(publishedAt desc) {
  _id,
  title,
  "slug": slug.current,
  excerpt,
  publishedAt,
  mainImage,
  "categories": categories[]->title
}`;

export const postQuery = groq`*[_type == "post" && slug.current == $slug && (!defined(publishedAt) || publishedAt <= now())][0] {
  _id,
  title,
  "slug": slug.current,
  excerpt,
  publishedAt,
  mainImage,
  body,
  "author": author->{ name, image },
  "categories": categories[]->title
}`;

export const postSitemapQuery = groq`*[_type == "post" && defined(slug.current) && (!defined(publishedAt) || publishedAt <= now())] {
  "slug": slug.current,
  publishedAt
}`;
