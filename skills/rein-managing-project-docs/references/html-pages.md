# Pages in HTML

Section 8 of SKILL.md. Template paths are relative to this skill's folder.

Markdown is the default. An explainer, a test record or research may be a web page when it needs a picture, a filter,
or reads better laid out. Plans and decision records stay Markdown. Page drafts of a product (mockups) follow the
product, not these templates.

| Page | Template | Goes to |
| --- | --- | --- |
| How something works | `assets/templates/explain.html` | `docs/process/explain/<topic>.html` |
| What was tested, the verdict, the evidence | `assets/templates/test.html` | `docs/process/work/<date>-<short-name>/test.html` |
| A question, what was found, how sure each finding is | `assets/templates/note.html` | `docs/process/notes/<date>-<short-name>.html` |

1. Copy the template. Set `<html lang>`, the title and every word a reader sees in the user's language, the `ui-text`
   block included.
2. Keep the parts that fit, delete the rest; each part has a comment saying what it is for. Write real content; the
   facts table on the cover says what the page is based on (files, version, date), so a reader can tell whether it is
   still true.
3. Keep both style blocks and the script as they are. Styles for this page only go at the end of the second style
   block. Colours carry meaning only: blue is the one accent (links, where you are); green passed or confirmed; amber
   needs attention; red failed; purple inferred. The look matches the requirement pages on purpose.
4. One file, nothing loaded from the network. Pictures are inline SVG with the template's classes, so both themes
   stay readable.
