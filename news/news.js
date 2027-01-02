// news/index.json(목록)과 news/날짜.json(그날 소식)을 읽어 화면에 그립니다
{
  const issue = document.getElementById("issue"), past = document.getElementById("past");
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const link = (text, href) => { const a = el("a", text); if (/^https?:\/\//.test(href)) { a.href = href; a.target = "_blank"; a.rel = "noopener"; } return a; };
  const day = (d) => { const [y, m, n] = d.split("-").map(Number); return `${y}년 ${m}월 ${n}일 ${"일월화수목금토"[new Date(y, m - 1, n).getDay()]}요일`; };
  const when = (d) => { const t = el("time", day(d)); t.dateTime = d; return t; };
  const get = async (name) => { const r = await fetch(`news/${name}.json`, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); return r.json(); };

  const chart = (c) => {
    const f = el("figure", null, "bars"), max = Math.max(...c.rows.map((r) => r[1]));
    f.append(el("figcaption", c.title));
    for (const [name, value] of c.rows) {
      const row = el("div"), bar = el("i");
      bar.style.width = (value / max) * 100 + "%";
      row.append(el("span", name), bar, el("b", value + c.unit));
      f.append(row);
    }
    return f;
  };

  const story = (s) => {
    const n = el("section", null, "story");
    n.dataset.tag = s.tag;
    n.append(el("span", s.tag, "tag"), el("h3", s.title), el("p", s.body));
    if (s.chart) n.append(chart(s.chart));
    const easy = el("p", null, "easy");
    easy.append(el("b", "쉽게 말하면"), s.easy);
    const from = el("p", "출처 ", "from");
    for (const src of s.sources) from.append(link(src.name, src.url));
    n.append(easy, from);
    return n;
  };

  const show = (d) => {
    const tags = el("div", null, "tags"), stories = d.stories.map(story);
    const names = ["전체", ...new Set(d.stories.map((s) => s.tag))];
    for (const name of names) {
      const b = el("button", name);
      b.type = "button";
      b.setAttribute("aria-pressed", name === "전체");
      b.onclick = () => {
        for (const o of tags.children) o.setAttribute("aria-pressed", o === b);
        for (const s of stories) s.hidden = name !== "전체" && s.dataset.tag !== name;
      };
      tags.append(b);
    }
    issue.replaceChildren(when(d.date), el("h2", d.title), el("p", d.summary), tags, ...stories);
  };

  const start = async () => {
    try {
      const list = await get("index");
      if (!list.length) { issue.replaceChildren(el("p", "아직 올라온 소식이 없습니다.")); return; }
      const want = location.hash.slice(1), now = list.find((i) => i.date === want) || list[0];
      past.replaceChildren(...list.slice(0, 60).map((i) => {
        const li = el("li"), a = el("a");
        a.href = "#" + i.date;
        if (i === now) a.setAttribute("aria-current", "true");
        a.append(when(i.date), i.title);
        li.append(a);
        return li;
      }));
      show(await get(now.date));
    } catch { issue.replaceChildren(el("p", "소식을 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.")); }
  };
  addEventListener("hashchange", () => { start(); document.querySelector("main").scrollIntoView(); });
  start();
}
