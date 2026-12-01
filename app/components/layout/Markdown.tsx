import MarkdownIt from "markdown-it";
import styles from "./Markdown.module.css";

const markdown = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
});

export default function Markdown({ mdText }: { mdText: string }) {
  return (
    <div
      className={styles.md}
      dangerouslySetInnerHTML={{ __html: markdown.render(mdText) }}
    />
  );
}
