"use strict";
// Year Wrap-Up: a full-window story slideshow built from api("wrapup", year).
// Uses $, esc, dur, api from app.js.
const WU = { data: null, i: 0, slides: [], timer: null, t0: 0, left: 0, paused: false, el: null, raf: 0 };
const WU_MS = 8500;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_L = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYS_L = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const THEMES = [
  ["#5b8cff", "#8b5cf6", "#ff4f8b"], ["#ff7a45", "#ff3d71", "#ffd166"], ["#00d2a8", "#2f80ed", "#a6ff4d"],
  ["#c04bff", "#3b2bff", "#ff5fd2"], ["#ffbf3c", "#ff6b3c", "#ff3c8e"], ["#2ee6d6", "#4f6bff", "#b14bff"],
];

const hrs = s => Math.round((s || 0) / 3600);
const hrs1 = s => ((s || 0) / 3600).toFixed(1).replace(/\.0$/, "");
const wuUrl = u => u ? `url('${String(u).replace(/'/g, "%27")}')` : "none";
function wuCover(g, name) {
  if (!g) return "";
  const st = g.cover ? `background-image:${wuUrl(g.cover)}` : `background:linear-gradient(150deg,hsl(${hue(g.name)} 55% 35%),hsl(${(hue(g.name) + 50) % 360} 60% 15%))`;
  return `<div class="wu-cover" style="${st}">${name || !g.cover ? `<div class="nm">${esc(g.name)}</div>` : ""}</div>`;
}
const dLong = ts => new Date(ts * 1000).toLocaleDateString([], { day: "numeric", month: "long" });
const dIso = s => new Date(s + "T12:00").toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const tier = p => p == null ? ["#9aa4b8", "Unrated"] : p < 5 ? ["#ffd166", "Ultra rare"] : p < 15 ? ["#c77dff", "Rare"] : p < 50 ? ["#4cc9f0", "Uncommon"] : ["#adb5bd", "Common"];
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;

// ------------------------------------------------------------------ slides
function wuBuild(d) {
  const S = [], top = d.top, g1 = top[0], A = d.ach;
  const add = (bg, html, opts = {}) => S.push({ bg, html, ...opts });
  if (!d.total && !A.count) {
    add(null, () => `<div class="wu-kicker">${d.year}</div><h1 class="wu-h">Nothing tracked in ${d.year}</h1>
      <p class="wu-sub">Play something and come back. Pick another year at the top right.</p>`, { stay: true });
    return S;
  }

  // 1 intro
  add(g1?.hero, () => {
    const pos = [[6, 14, -8], [80, 10, 7], [12, 60, 6], [84, 58, -6], [44, 74, 4], [28, 6, -4], [64, 70, -9], [60, 4, 5]];
    const col = d.all_games.filter(g => g.cover).slice(0, 8).map((g, i) =>
      `<div class="wu-cover" style="background-image:${wuUrl(g.cover)};left:${pos[i][0]}%;top:${pos[i][1]}%;--r:${pos[i][2]}deg;animation-delay:${-i * 1.3}s"></div>`).join("");
    return `<div class="wu-collage" style="opacity:1;transform:none;animation:none">${col}</div>
      <div class="wu-kicker" style="--i:0">KILA Local Game Library presents</div>
      <div class="wu-big wu-pop" style="--i:1">${d.year}</div>
      <h1 class="wu-h" style="--i:2">Your year in games</h1>
      <p class="wu-sub" style="--i:3">Every session, every unlock, every late night. Let's look back.</p>`;
  });

  // 2 total time
  if (d.total) add(g1?.hero, () => {
    const days = (d.total / 86400).toFixed(1), films = Math.round(d.total / 7200);
    return `<div class="wu-kicker" style="--i:0">This year you played for</div>
      <div class="wu-big" style="--i:1"><span data-count="${hrs(d.total)}">0</span><small>hours</small></div>
      <p class="wu-sub" style="--i:2">That's <b>${days} full days</b> inside your games, or about <b>${films} movies</b> back to back.</p>
      <div class="wu-pills" style="--i:3">
        <div class="wu-pill"><b data-count="${d.sessions}">0</b><span>sessions</span></div>
        <div class="wu-pill"><b data-count="${d.days}">0</b><span>days you played</span></div>
        <div class="wu-pill"><b>${dur(d.avg_session)}</b><span>average session</span></div>
      </div>
      ${d.tracked_since && new Date(d.tracked_since * 1000).getFullYear() === d.year && new Date(d.tracked_since * 1000).getMonth() > 0
        ? `<div class="wu-foot" style="--i:4">Playtime tracked from ${dLong(d.tracked_since)}</div>` : ""}`;
  });

  // 3 games wall
  if (top.length) add(top[1]?.hero || g1.hero, () => `
      <div class="wu-kicker" style="--i:0">Your library this year</div>
      <h1 class="wu-h" style="--i:1"><span data-count="${d.games}">0</span> games played${d.new_games && d.new_games < d.games ? `, <span data-count="${d.new_games}">0</span> of them new to you` : ""}</h1>
      <div class="wu-wall" style="--i:2">${d.all_games.map(g => wuCover(g)).join("")}</div>`);

  // 4 #1 game
  if (g1) add(g1.hero, () => `
      <div class="wu-hero">
        <div class="wu-anim wu-pop wu-herocov" style="--i:1">${wuCover(g1)}</div>
        <div class="info">
          <div class="wu-kicker wu-anim" style="--i:0">Your game of the year</div>
          <h1 class="wu-h wu-anim" style="--i:2">${esc(g1.name)}</h1>
          <div class="wu-big wu-anim" style="--i:3;font-size:clamp(70px,9vw,140px)"><span data-count="${hrs(g1.seconds)}">0</span><small>h</small></div>
          <p class="wu-sub wu-anim" style="--i:4"><b>${Math.round(g1.share * 100)}%</b> of all your playtime, across <b>${g1.sessions}</b> sessions.
          ${g1.new && d.new_games < d.games ? `You first launched it on <b>${dLong(g1.first_ever)}</b>.` : ""}</p>
        </div>
      </div>`);

  // 5 top list
  if (top.length > 1) add(top[1].hero || g1.hero, () => `
      <div class="wu-kicker" style="--i:0">Your most played</div>
      <h1 class="wu-h" style="--i:1">Top ${Math.min(5, top.length)} of ${d.year}</h1>
      <div class="wu-list" style="--i:2">${top.slice(0, 5).map((g, i) => `
        <div class="wu-row ${i ? "" : "first"}"><div class="fill" data-w="${(g.seconds / g1.seconds * 100).toFixed(1)}"></div>
          <div class="n">${i + 1}</div>${wuCover(g)}
          <div class="t"><b>${esc(g.name)}</b><span>${plural(g.sessions, "session")} · ${Math.round(g.share * 100)}% of your time${g.new && d.new_games < d.games ? " · new this year" : ""}</span></div>
          <div class="h">${dur(g.seconds, true)}</div></div>`).join("")}</div>`, { after: el => setTimeout(() => $$(".fill", el).forEach(f => f.style.width = f.dataset.w + "%"), 400) });

  // 6 months
  if (d.total) {
    const mx = Math.max(...d.months.map(m => m.seconds)), pk = d.months.findIndex(m => m.seconds === mx);
    add(d.months[pk].top?.hero, () => `
      <div class="wu-kicker" style="--i:0">Month by month</div>
      <h1 class="wu-h" style="--i:1">${MONTHS_L[pk]} was your biggest month</h1>
      <p class="wu-sub" style="--i:2"><b>${hrs(mx)} hours</b> played${d.months[pk].top ? `, mostly in <b>${esc(d.months[pk].top.name)}</b>` : ""}.</p>
      <div class="wu-months" style="--i:3">${d.months.map((m, i) => `
        <div class="wu-mo ${i === pk ? "peak" : ""}">
          <div class="bar" data-h="${mx ? (m.seconds / mx * 100).toFixed(1) : 0}">${m.top && m.seconds > mx * .08 ? wuCover(m.top) : ""}</div>
          <div class="lb">${MONTHS[i]}</div><div class="hv">${m.seconds ? hrs1(m.seconds) + "h" : "&nbsp;"}</div></div>`).join("")}</div>`,
      { after: el => setTimeout(() => $$(".wu-mo .bar", el).forEach(b => b.style.height = `calc(${b.dataset.h}% - 50px)`), 500) });
  }

  // 7 when you play
  if (d.total) add(null, () => {
    const hm = Math.max(...d.hour), ph = d.hour.indexOf(hm), wm = Math.max(...d.weekday), pw = d.weekday.indexOf(wm);
    const R = 170, r0 = 46, c = 180;
    const wedges = d.hour.map((v, h) => {
      const a0 = (h / 24) * 2 * Math.PI - Math.PI / 2 + .02, a1 = ((h + 1) / 24) * 2 * Math.PI - Math.PI / 2 - .02;
      const r = r0 + (R - r0) * (hm ? v / hm : 0);
      const p = (a, rr) => `${(c + rr * Math.cos(a)).toFixed(1)},${(c + rr * Math.sin(a)).toFixed(1)}`;
      const night = h >= 22 || h < 5;
      return `<path d="M${p(a0, r0)} L${p(a0, r)} A${r},${r} 0 0 1 ${p(a1, r)} L${p(a1, r0)} A${r0},${r0} 0 0 0 ${p(a0, r0)}Z"
        fill="${h === ph ? "var(--c3)" : night ? "var(--c2)" : "var(--c1)"}" opacity="${h === ph ? 1 : .75}"/>`;
    }).join("");
    const lbl = [[0, "12AM"], [6, "6AM"], [12, "12PM"], [18, "6PM"]].map(([h, t]) => {
      const a = (h / 24) * 2 * Math.PI - Math.PI / 2;
      return `<text x="${c + 178 * Math.cos(a)}" y="${c + 178 * Math.sin(a) + 4}" text-anchor="middle">${t}</text>`;
    }).join("");
    const hh = h => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: "numeric" });
    return `<div class="wu-kicker" style="--i:0">When you play</div>
      <h1 class="wu-h" style="--i:1">${d.night_share >= .3 ? "The night was yours" : d.weekend_share >= .45 ? "Weekends were game time" : "Your daily rhythm"}</h1>
      <p class="wu-sub" style="--i:2">Peak hour: <b>${hh(ph)}–${hh((ph + 1) % 24)}</b>. Favourite day: <b>${DAYS_L[pw]}</b>.
        <b>${Math.round(d.night_share * 100)}%</b> of your time came after 10 PM, <b>${Math.round(d.weekend_share * 100)}%</b> on weekends.</p>
      <div class="wu-clock" style="--i:3">
        <svg class="wu-radial" viewBox="-20 -20 400 400"><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="rgba(255,255,255,.08)"/>${wedges}${lbl}
          <text x="${c}" y="${c + 5}" text-anchor="middle" style="font-size:15px;opacity:1;font-weight:800">24h</text></svg>
        <div class="wu-week">${d.weekday.map((v, i) => `<div class="${i === pw ? "pk" : ""}"><i data-h="${wm ? (v / wm * 165).toFixed(0) : 0}"></i><span>${DAYS[i]}</span></div>`).join("")}</div>
      </div>`;
  }, { after: el => setTimeout(() => $$(".wu-week i", el).forEach(b => b.style.height = b.dataset.h + "px"), 500) });

  // 8 records
  if (d.longest) add(d.longest.hero, () => {
    const b = d.busiest, s = d.streak;
    return `<div class="wu-kicker" style="--i:0">Personal records</div>
      <h1 class="wu-h" style="--i:1">Your biggest moments</h1>
      <div class="wu-cards" style="--i:2">
        <div class="wu-card"><div class="art" style="background-image:${wuUrl(d.longest.hero)}"></div>
          <div class="k">Longest session</div><div class="v">${dur(d.longest.seconds)}</div>
          <div class="d"><b>${esc(d.longest.name)}</b><br>${dateTime(d.longest.start)}</div></div>
        <div class="wu-card"><div class="art" style="background-image:${wuUrl(b.games[0]?.hero)}"></div>
          <div class="k">Busiest day</div><div class="v">${dur(b.seconds)}</div>
          <div class="d">${dIso(b.date)}</div><div class="mini">${b.games.map(g => wuCover(g)).join("")}</div></div>
        <div class="wu-card"><div class="art" style="background-image:${wuUrl(top[2]?.hero)}"></div>
          <div class="k">Longest streak</div><div class="v">${plural(s.days, "day")}</div>
          <div class="d">In a row, from ${dIso(s.from)} to ${dIso(s.to)}</div></div>
      </div>`;
  });

  // 9 achievements
  if (A.count) {
    const mx = Math.max(...A.month), pk = A.month.indexOf(mx);
    add(A.top[0]?.hero, () => `
      <div class="wu-kicker" style="--i:0">Achievements</div>
      <div class="wu-big" style="--i:1"><span data-count="${A.count}">0</span><small>unlocked</small></div>
      <p class="wu-sub" style="--i:2">Across <b>${A.games} games</b>. Your best month was <b>${MONTHS_L[pk]}</b> with ${mx}${A.best_day ? `, and on <b>${dIso(A.best_day.date)}</b> you earned ${A.best_day.count} in one day` : ""}.</p>
      <div class="wu-tiers" style="--i:3">${[["ultra", "Ultra rare", "under 5% of players", "#ffd166"], ["rare", "Rare", "5–15%", "#c77dff"], ["uncommon", "Uncommon", "15–50%", "#4cc9f0"], ["common", "Common", "over 50%", "#adb5bd"]]
        .map(([k, n, s, c]) => `<div class="wu-tier" style="--t:${c}"><b data-count="${A.tiers[k]}">0</b><span>${n}<br><small style="opacity:.7">${s}</small></span></div>`).join("")}</div>`);
  }

  // 10 rarest
  if (A.rarest.length) add(A.rarest[0].hero, () => `
      <div class="wu-kicker" style="--i:0">Your rarest unlocks</div>
      <h1 class="wu-h" style="--i:1">Only ${A.rarest[0].pct}% of players have ${esc(A.rarest[0].ach)}</h1>
      <div class="wu-achs" style="--i:2">${A.rarest.map(a => { const [c, n] = tier(a.pct); return `
        <div class="wu-ach" style="--t:${c}">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : `<div class="noimg"></div>`}
          <div><b>${esc(a.ach)}</b><div class="g">${esc(a.name)}</div><div class="ds">${esc(a.desc || "")}</div><div class="p">${n} · ${a.pct}%</div></div></div>`; }).join("")}</div>`);

  // 11 completion / progress
  if (A.completed.length || A.top.length) add((A.completed[0] || A.top[0]).hero, () => {
    const ring = (got, tot) => {
      const p = tot ? got / tot : 0, C = 2 * Math.PI * 50;
      return `<svg class="wu-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="10"/>
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--c1)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"
          data-off="${C * (1 - p)}" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1)"/>
        <text x="60" y="66" text-anchor="middle" fill="#fff" style="font:800 22px Segoe UI">${Math.round(p * 100)}%</text></svg>`;
    };
    return `<div class="wu-kicker" style="--i:0">${A.completed.length ? "Completed" : "Trophy hunting"}</div>
      <h1 class="wu-h" style="--i:1">${A.completed.length ? `You 100%'d ${plural(A.completed.length, "game")}` : "Where your achievements came from"}</h1>
      <div class="wu-cards" style="--i:2;grid-template-columns:repeat(${Math.min(5, (A.completed.length ? A.completed : A.top).length)},minmax(0,1fr))">
      ${(A.completed.length ? A.completed.map(g => ({ ...g, year: g.total, got: g.total })) : A.top).slice(0, 5).map(g => `
        <div class="wu-card" style="align-items:center;text-align:center;min-height:0"><div class="art" style="background-image:${wuUrl(g.hero)}"></div>
          ${ring(g.got, g.total)}<b style="font-size:15px">${esc(g.name)}</b>
          <div class="d">${A.completed.length ? `Finished ${dLong(g.at)}` : `+${g.year} this year · ${g.got}/${g.total}`}</div></div>`).join("")}</div>`;
  }, { after: el => setTimeout(() => $$("[data-off]", el).forEach(c => c.style.strokeDashoffset = c.dataset.off), 500) });

  // 12 firsts and lasts
  if (d.first_game) add(d.first_game.hero, () => `
      <div class="wu-kicker" style="--i:0">Bookends</div>
      <h1 class="wu-h" style="--i:1">How your year started, and where it is now</h1>
      <div class="wu-cards" style="--i:2">
        <div class="wu-card"><div class="art" style="background-image:${wuUrl(d.first_game.hero)}"></div>
          <div class="k">First tracked session</div><div class="v" style="font-size:30px">${esc(d.first_game.name)}</div><div class="d">${dateTime(d.first_game.start)}</div></div>
        ${A.first ? `<div class="wu-card"><div class="art" style="background-image:${wuUrl(A.first.hero)}"></div>
          <div class="k">First achievement</div><div style="display:flex;gap:12px;align-items:center">${A.first.icon ? `<img src="${esc(A.first.icon)}" style="width:56px;height:56px;border-radius:10px">` : ""}
          <div class="v" style="font-size:26px">${esc(A.first.ach)}</div></div><div class="d">${esc(A.first.name)} · ${dLong(A.first.time)}</div></div>` : ""}
        <div class="wu-card"><div class="art" style="background-image:${wuUrl(d.last_game.hero)}"></div>
          <div class="k">Most recent</div><div class="v" style="font-size:30px">${esc(d.last_game.name)}</div><div class="d">${dateTime(d.last_game.start)}</div></div>
      </div>`);

  // 13 persona
  if (d.personas.length) add(g1?.hero, () => `
      <div class="wu-kicker" style="--i:0">Your ${d.year} gamer type</div>
      <div class="wu-persona wu-pop" style="--i:1">${esc(d.personas[0].name)}</div>
      <p class="wu-sub" style="--i:2">${esc(d.personas[0].text)}</p>
      ${d.personas.length > 1 ? `<div class="wu-tags" style="--i:3">${d.personas.slice(1).map(p => `<div class="wu-tag" title="${esc(p.text)}">also ${/^[AEIOU]/i.test(p.name) ? "an" : "a"} ${esc(p.name)}</div>`).join("")}</div>` : ""}`);

  // 14 summary
  add(g1?.hero, () => `
      <div class="wu-sum wu-pop" style="--i:0">
        <div><div class="who">KILA · Wrap-Up</div><div class="yr">${d.year}</div>
          ${d.personas[0] ? `<div class="wu-tag" style="display:inline-block;margin-top:10px">${esc(d.personas[0].name)}</div>` : ""}
          <div class="covers">${top.slice(0, 5).map(g => wuCover(g)).join("")}</div></div>
        <div class="grid">
          <div class="wide"><span>Game of the year</span><b>${esc(g1?.name || "—")}</b></div>
          <div><span>Hours played</span><b>${hrs(d.total)}</b></div>
          <div><span>Games</span><b>${d.games}</b></div>
          <div><span>Sessions</span><b>${d.sessions}</b></div>
          <div><span>Days played</span><b>${d.days}</b></div>
          <div><span>Achievements</span><b>${A.count}</b></div>
          <div><span>Ultra rare</span><b>${A.tiers.ultra}</b></div>
          <div><span>Longest session</span><b>${d.longest ? dur(d.longest.seconds) : "—"}</b></div>
          <div><span>Best streak</span><b>${plural(d.streak.days, "day")}</b></div>
        </div>
      </div>
      <div class="wu-btns" style="--i:1"><button id="wuSave"><svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>Save as image</button><button class="ghost" id="wuSaveAll"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>Save whole Wrap-Up</button><button class="ghost" id="wuReplay">Watch again</button><button class="ghost" id="wuClose2">Close</button></div>`,
    { stay: true, after: el => { $("#wuSave", el).onclick = () => wuSnap(true); $("#wuSaveAll", el).onclick = wuSaveAll; $("#wuReplay", el).onclick = () => wuGo(0); $("#wuClose2", el).onclick = wuClose; } });
  return S;
}

// ------------------------------------------------------------------ player
function wuCount(el) {
  $$("[data-count]", el).forEach(n => {
    const to = +n.dataset.count, t0 = performance.now(), ms = 1400;
    const step = t => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); n.textContent = Math.round(to * e).toLocaleString(); if (p < 1) requestAnimationFrame(step); };
    setTimeout(() => requestAnimationFrame(step), 350);
  });
}
function wuGo(i) {
  const W = WU, sl = W.slides;
  if (i < 0) i = 0;
  if (i >= sl.length) i = sl.length - 1;
  W.i = i;
  const s = sl[i], th = THEMES[i % THEMES.length], root = W.el;
  root.style.setProperty("--c1", th[0]); root.style.setProperty("--c2", th[1]); root.style.setProperty("--c3", th[2]);
  $(".wu-bg", root).style.backgroundImage = wuUrl(s.bg);
  $(".wu-bg", root).style.opacity = s.bg ? 1 : 0;
  const stage = $(".wu-stage", root);
  stage.innerHTML = `<div class="wu-slide">${s.html()}</div>`;
  if (s.after) s.after(stage);
  wuCount(stage);
  $$(".wu-bars i", root).forEach((b, k) => { b.classList.toggle("done", k < i); $("b", b).style.width = k < i ? "100%" : "0"; });
  W.t0 = performance.now(); W.left = s.stay ? Infinity : WU_MS;
}
function wuTick(t) {
  const W = WU;
  if (!W.el) return;
  if (!W.paused && W.left !== Infinity) {
    const el = t - W.t0, p = Math.min(1, el / W.left);
    const bar = $$(".wu-bars i b", W.el)[W.i];
    if (bar) bar.style.width = p * 100 + "%";
    if (p >= 1) wuGo(W.i + 1);
  } else if (W.paused) W.t0 = t - (W.pauseAt || 0);
  W.raf = requestAnimationFrame(wuTick);
}
function wuPause(on) {
  const W = WU;
  if (on && !W.paused) W.pauseAt = performance.now() - W.t0;
  W.paused = on;
  $("#wuPause").innerHTML = on ? ICON.play : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';
}
function wuKey(e) {
  if (!WU.el) return;
  if (e.key === "ArrowRight") wuGo(WU.i + 1);
  else if (e.key === "ArrowLeft") wuGo(WU.i - 1);
  else if (e.key === " ") { e.preventDefault(); wuPause(!WU.paused); }
  else if (e.key === "Escape") wuClose();
  else if (e.key === "a" || e.key === "A") wuSaveAll();
  else if (e.key === "s" || e.key === "S") wuSnap(WU.i === WU.slides.length - 1);
}
// Save the summary card (card=true) or the whole current slide as a PNG; controls are hidden for the capture.
async function wuSnap(card) {
  const W = WU;
  if (!W.el || W.snapping) return;
  W.snapping = true;
  const wasPaused = W.paused;
  wuPause(true);
  W.el.classList.add("wu-snap");
  let rect = null;
  const sum = card && $(".wu-sum", W.el);
  if (sum) {
    const r = sum.getBoundingClientRect(), pad = 40;
    rect = { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
  }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))));
  let res;
  try {
    res = await api("save_wrapup_image", rect, window.innerWidth,
      `KILA Wrap-Up ${W.data.year}${sum ? "" : ` - slide ${W.i + 1}`}`);
  } catch (e) { res = { ok: false, error: String(e) }; }
  W.el?.classList.remove("wu-snap");
  if (!wasPaused) wuPause(false);
  W.snapping = false;
  if (res && res.ok) { note(`Saved ${res.path.split("\\").pop()} (${res.w}×${res.h})`); api("open_path", res.path); }
  else if (res && res.error) note("Couldn't save the image: " + res.error);
}
// Save every slide (plus the summary card and a data copy) into one folder.
async function wuSaveAll() {
  const W = WU;
  if (!W.el || W.snapping) return;
  const year = W.data.year;
  wuPause(true);
  const folder = await api("pick_wrapup_folder", year);
  if (!folder || !W.el) return;
  W.snapping = true;
  const back = W.i, n = W.slides.length, wait = ms => new Promise(r => setTimeout(r, ms));
  let saved = 0;
  try {
    for (let i = 0; i < n && W.el; i++) {
      wuGo(i); wuPause(true);
      note(`Saving the Wrap-Up… slide ${i + 1} of ${n}`, true);
      await wait(2600);  // let the entrance animations, count-ups and bars finish
      W.el.classList.add("wu-snap");
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))));
      const title = ($(".wu-kicker", W.el)?.textContent || (i === n - 1 ? "Summary" : "Slide")).trim();
      const nm = `${String(i + 1).padStart(2, "0")} - ${title.charAt(0).toUpperCase() + title.slice(1).toLowerCase()}`;
      const r = await api("save_wrapup_image", null, window.innerWidth, nm, folder);
      if (r && r.ok) saved++;
      const sum = $(".wu-sum", W.el);
      if (sum) {
        const b = sum.getBoundingClientRect(), pad = 40;
        const r2 = await api("save_wrapup_image", { x: b.left - pad, y: b.top - pad, w: b.width + pad * 2, h: b.height + pad * 2 },
          window.innerWidth, `${year} summary card`, folder);
        if (r2 && r2.ok) saved++;
      }
      W.el?.classList.remove("wu-snap");
    }
  } finally {
    W.el?.classList.remove("wu-snap");
    W.snapping = false;
  }
  if (!W.el) return;
  wuGo(back); wuPause(true);
  note(`Saved ${saved} images + the data copy to ${folder}`);
  api("open_path", folder);
}
function wuClose() {
  cancelAnimationFrame(WU.raf);
  document.removeEventListener("keydown", wuKey);
  WU.el?.remove(); WU.el = null;
}
async function openWrapUp(year, start) {
  wuClose();
  const d = await api("wrapup", year || null);
  const root = document.createElement("div");
  root.className = "wu";
  WU.data = d; WU.slides = wuBuild(d); WU.el = root; WU.paused = false;
  root.innerHTML = `<div class="wu-bg"></div><div class="wu-blob b1"></div><div class="wu-blob b2"></div><div class="wu-blob b3"></div><div class="wu-grain"></div>
    <div class="wu-bars">${WU.slides.map(() => "<i><b></b></i>").join("")}</div>
    <div class="wu-top"><div class="brand">${d.year} Wrap-Up</div><div class="sp"></div>
      <select id="wuYear" title="Pick a year">${d.years.map(y => `<option ${y === d.year ? "selected" : ""}>${y}</option>`).join("")}</select>
      <button id="wuAll" title="Save the whole Wrap-Up: every slide as an image + a data copy (A)"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button><button id="wuSnap" title="Save this slide as an image (S)"><svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg></button><button id="wuPause" title="Pause (Space)"></button><button id="wuX" title="Close (Esc)">${ICON.x}</button></div>
    <div class="wu-nav l" title="Back"></div><div class="wu-nav r" title="Next"></div>
    <div class="wu-stage"></div><div class="wu-hint">Click right or left side, or use ← → · Space pauses · S saves this slide · A saves everything · Esc closes</div>`;
  document.body.appendChild(root);
  $(".wu-nav.l", root).onclick = () => wuGo(WU.i - 1);
  $(".wu-nav.r", root).onclick = () => wuGo(WU.i + 1);
  $("#wuX", root).onclick = wuClose;
  $("#wuPause", root).onclick = () => wuPause(!WU.paused);
  $("#wuSnap", root).onclick = () => wuSnap(false);
  $("#wuAll", root).onclick = wuSaveAll;
  $("#wuYear", root).onchange = e => openWrapUp(+e.target.value);
  document.addEventListener("keydown", wuKey);
  wuPause(false);
  wuGo(start || 0);
  if (start != null) wuPause(true);
  WU.raf = requestAnimationFrame(wuTick);
}
