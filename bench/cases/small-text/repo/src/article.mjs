import { slugify } from './slug.mjs';

export const articlePath = ({ title }) => `/artigos/${slugify(title)}`;
