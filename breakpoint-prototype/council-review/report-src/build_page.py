"""Builds the published HTML page from the report's Markdown body and a hand-made header."""
import re, sys, html
from markdown_it import MarkdownIt  # CommonMark, so the page renders lists as GitHub does
from pathlib import Path

body_md = Path(sys.argv[1]).read_text()
header_html = Path(sys.argv[2]).read_text()
out = Path(sys.argv[3])

# The Markdown starts with its own title block; the page uses the designed header instead.
body_md = body_md.split('\n## 1. Verdict', 1)
body_md = '## 1. Verdict' + body_md[1]
body = MarkdownIt('commonmark').enable('table').render(body_md)

# Stacked tables on phones: label every cell with its column heading.
def label_table(m):
    t = m.group(0)
    heads = [re.sub('<[^>]+>', '', h).strip() for h in re.findall(r'<th[^>]*>(.*?)</th>', t, re.S)]
    def tr(mm):
        cells = re.findall(r'<td([^>]*)>(.*?)</td>', mm.group(0), re.S)
        return '<tr>' + ''.join(f'<td data-l="{html.escape(heads[i] if i < len(heads) else "")}"{a}>{c}</td>' for i, (a, c) in enumerate(cells)) + '</tr>'
    t = re.sub(r'<tr>\s*(<td.*?)</tr>', tr, t, flags=re.S)
    return '<div class="tbl">' + t.replace('<table>', '<table class="stack">', 1) + '</div>'
body = re.sub(r'<table>.*?</table>', label_table, body, flags=re.S)

# Section anchors and the link row.
secs = []
def anchor(m):
    text = re.sub('<[^>]+>', '', m.group(1))
    num = text.split('.')[0].strip()
    sid = 's' + num if num.isdigit() else re.sub('[^a-z0-9]+', '-', text.lower()).strip('-')
    secs.append((sid, text))
    return f'<h2 id="{sid}">{m.group(1)}</h2>'
body = re.sub(r'<h2>(.*?)</h2>', anchor, body)
short = {'s1': 'Verdict', 's2': 'Works', 's3': 'Risks', 's4': 'Experts', 's5': 'UX review', 's6': 'Disagreements', 's7': 'Open questions',
         's8': 'Research plan', 's9': 'Development plan', 's10': 'Growth ideas', 's11': "Can't answer", 's12': 'Decisions'}
nav = '<nav class="scroll" aria-label="Sections">' + ''.join(f'<a href="#{sid}">{short.get(sid, "Method")}</a>' for sid, _ in secs) + '</nav>'

# Expert sub-sections get ids too.
body = re.sub(r'<h3>(4\.(\d) [^<]*)</h3>', lambda m: f'<h3 id="e{m.group(2)}">{m.group(1)}</h3>', body)
# Images become figures.
def figures(m):
    imgs = re.findall(r'<img src="([^"]*)" alt="([^"]*)"\s*/?>', m.group(1))
    return ''.join(f'<figure><img alt="{a}" src="{src}" loading="lazy"><figcaption>{a}</figcaption></figure>' for src, a in imgs)
body = re.sub(r'<p>((?:\s*<img [^>]+>\s*)+)</p>', figures, body)
# The report keeps its figures in evidence/; the page serves them beside index.html.
body = body.replace('src="evidence/', 'src="')
# Mark labels.
body = body.replace('<strong>Measured:</strong>', '<strong class="tag m">Measured</strong>').replace('<strong>Measured</strong>', '<strong class="tag m">Measured</strong>')
body = body.replace('<strong>Assumption:</strong>', '<strong class="tag a">Assumption</strong>').replace('<strong>assumption</strong>', '<strong class="tag a">assumption</strong>')
body = body.replace('<strong>Measured (simulation):</strong>', '<strong class="tag m">Measured (simulation)</strong>')

page = header_html.replace('<!--NAV-->', nav).replace('<!--BODY-->', body)
assert '⟦' not in page, 'unfilled placeholder: ' + page[page.index('⟦') - 80: page.index('⟦') + 40]
out.write_text(page)
print('wrote', out, len(page), 'bytes;', len(secs), 'sections')
