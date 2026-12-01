import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false, linkify: false });

markdown.renderer.rules.image = (
  tokens,
  index,
  options,
  environment,
  renderer,
) =>
  markdown.utils.escapeHtml(
    renderer.renderInlineAsText(
      tokens[index].children ?? [],
      options,
      environment,
    ),
  );

markdown.validateLink = (address) => {
  try {
    const url = new URL(address);
    return (
      url.protocol === "https:" ||
      url.protocol === "http:" ||
      url.protocol === "mailto:"
    );
  } catch {
    return false;
  }
};

export function renderShowcaseMarkdown(body: string) {
  const tokens = markdown.parse(body, {});
  for (const token of tokens) {
    if (token.type === "heading_open" || token.type === "heading_close") {
      token.tag = `h${Math.min(Number(token.tag.slice(1)) + 1, 6)}`;
    }
  }
  return markdown.renderer.render(tokens, markdown.options, {});
}

export function showcaseExcerpt(body: string) {
  return markdown
    .parse(body, {})
    .flatMap(
      (token) => token.children?.map((child) => child.content).join("") ?? [],
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
