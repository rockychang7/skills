"""把一个文件夹里的 Markdown 笔记合成一份带目录的 HTML。"""
import argparse
import html
import pathlib


def build(folder: pathlib.Path, title: str) -> str:
    notes = sorted(folder.glob("*.md"))
    toc = "".join(f'<li><a href="#n{i}">{html.escape(p.stem)}</a></li>' for i, p in enumerate(notes))
    body = "".join(
        f'<section id="n{i}"><h2>{html.escape(p.stem)}</h2><pre>{html.escape(p.read_text(encoding="utf-8"))}</pre></section>'
        for i, p in enumerate(notes)
    )
    return f"<!doctype html><meta charset=utf-8><title>{html.escape(title)}</title><h1>{html.escape(title)}</h1><ol>{toc}</ol>{body}"


def main() -> None:
    ap = argparse.ArgumentParser(description="把 Markdown 笔记合成一份带目录的 HTML")
    ap.add_argument("folder", type=pathlib.Path)
    ap.add_argument("-o", "--out", type=pathlib.Path, default=pathlib.Path("notes.html"))
    ap.add_argument("--title", default="笔记合集")
    a = ap.parse_args()
    a.out.write_text(build(a.folder, a.title), encoding="utf-8")


if __name__ == "__main__":
    main()
