"""Year Wrap-Up: every stat for one calendar year, computed from tracker.db sessions + unlocks.
Only time the tracker (or AMD history) actually saw in that year counts; Steam/emulator baselines
have no dates, so they are left out.
"""
import datetime as dt
import time
from collections import Counter, defaultdict

import core


def _chunks(start, end):
    """Split a session into pieces that never cross an hour boundary: (local datetime, seconds)."""
    t = start
    while t < end:
        d = dt.datetime.fromtimestamp(t)
        nxt = (d.replace(minute=0, second=0, microsecond=0) + dt.timedelta(hours=1)).timestamp()
        stop = min(nxt, end)
        yield d, stop - t
        t = stop


def default_img_url(p):
    """Same URLs app.pyw's img_url gives (cache-relative -> /cache/..., absolute -> /file?p=...)."""
    import os
    import urllib.parse
    if not p:
        return None
    if p.startswith("http"):
        return p
    if not os.path.isabs(p):
        return "/cache/" + p.replace("\\", "/")
    return "/file?p=" + urllib.parse.quote(p)


def years():
    """Years that have any tracked play or achievement unlock, newest first (current year always)."""
    c = core.db()
    ys = {dt.datetime.now().year}
    for q in ("SELECT DISTINCT strftime('%Y', start, 'unixepoch', 'localtime') y FROM sessions",
              "SELECT DISTINCT strftime('%Y', unlocked_at, 'unixepoch', 'localtime') y FROM unlocks WHERE unlocked_at>0"):
        ys |= {int(r["y"]) for r in c.execute(q) if r["y"] and r["y"].isdigit() and int(r["y"]) >= 2000}
    return sorted(ys, reverse=True)


def build(year, img_url=default_img_url):
    c = core.db()
    y0 = dt.datetime(year, 1, 1).timestamp()
    y1 = dt.datetime(year + 1, 1, 1).timestamp()
    games = {g["id"]: g for g in c.execute("SELECT * FROM games")}
    hidden = {gid for gid, g in games.items() if g["hidden"]}

    def card(gid):
        g = games.get(gid)
        if not g:
            return {"id": gid, "name": "?", "cover": None, "hero": None}
        return {"id": gid, "name": core.display_name(g), "cover": img_url(g["custom_cover"] or g["cover"]),
                "hero": img_url(g["hero"]) or img_url(g["custom_cover"] or g["cover"])}

    # ---------------------------------------------------------------- playtime
    per_game = Counter()
    sess_n = Counter()
    month = [0.0] * 12
    month_game = [Counter() for _ in range(12)]
    wday = [0.0] * 7
    hour = [0.0] * 24
    day = Counter()
    day_game = defaultdict(Counter)
    sessions = []
    first_ever = {r["game_id"]: r["f"] for r in c.execute("SELECT game_id, MIN(start) f FROM sessions GROUP BY game_id")}
    for s in c.execute("SELECT game_id, start, end, exe FROM sessions WHERE end>? AND start<? ORDER BY start", (y0, y1)):
        if s["game_id"] in hidden:
            continue
        a, b = max(s["start"], y0), min(s["end"], y1)
        if b - a < 1:
            continue
        gid = s["game_id"]
        per_game[gid] += b - a
        sess_n[gid] += 1
        sessions.append((gid, a, b))
        for d, secs in _chunks(a, b):
            month[d.month - 1] += secs
            month_game[d.month - 1][gid] += secs
            wday[d.weekday()] += secs
            hour[d.hour] += secs
            k = d.strftime("%Y-%m-%d")
            day[k] += secs
            day_game[k][gid] += secs

    total = sum(per_game.values())
    top = []
    for gid, secs in per_game.most_common():
        x = card(gid)
        x.update(seconds=secs, sessions=sess_n[gid], share=secs / total if total else 0,
                 first_ever=first_ever.get(gid), new=bool(first_ever.get(gid) and first_ever[gid] >= y0))
        top.append(x)

    longest = None
    if sessions:
        gid, a, b = max(sessions, key=lambda s: s[2] - s[1])
        longest = dict(card(gid), start=a, seconds=b - a)

    busiest = None
    if day:
        k, secs = day.most_common(1)[0]
        busiest = {"date": k, "seconds": secs,
                   "games": [dict(card(g), seconds=v) for g, v in day_game[k].most_common(4)]}

    # streak of consecutive days with play
    days_sorted = sorted(dt.date.fromisoformat(k) for k in day)
    best, cur, best_end = 0, 0, None
    prev = None
    for d in days_sorted:
        cur = cur + 1 if prev and (d - prev).days == 1 else 1
        if cur > best:
            best, best_end = cur, d
        prev = d
    streak = {"days": best, "from": (best_end - dt.timedelta(days=best - 1)).isoformat() if best_end else None,
              "to": best_end.isoformat() if best_end else None}

    months = []
    for i in range(12):
        g = month_game[i].most_common(1)
        months.append({"month": i + 1, "seconds": month[i], "top": dict(card(g[0][0]), seconds=g[0][1]) if g else None})

    first_game = dict(card(sessions[0][0]), start=sessions[0][1]) if sessions else None
    last_game = dict(card(sessions[-1][0]), start=sessions[-1][1]) if sessions else None
    night = sum(hour[h] for h in (22, 23, 0, 1, 2, 3, 4))
    weekend = wday[5] + wday[6]
    lens = [b - a for _, a, b in sessions]

    # ---------------------------------------------------------------- achievements
    unl = [dict(r) for r in c.execute(
        "SELECT u.game_id, u.api, u.unlocked_at, u.source, a.name, a.description, a.icon, a.icon_url, a.global_pct "
        "FROM unlocks u LEFT JOIN achievements a ON a.game_id=u.game_id AND lower(a.api)=lower(u.api) "
        "WHERE u.unlocked_at>=? AND u.unlocked_at<? ORDER BY u.unlocked_at", (y0, y1))]
    unl = [u for u in unl if u["game_id"] not in hidden]

    def ach(u):
        return dict(card(u["game_id"]), ach=u["name"] or u["api"], desc=u["description"],
                    icon=img_url(u["icon"]) or u["icon_url"], pct=u["global_pct"], time=u["unlocked_at"])

    ach_month = [0] * 12
    ach_game = Counter()
    for u in unl:
        ach_month[dt.datetime.fromtimestamp(u["unlocked_at"]).month - 1] += 1
        ach_game[u["game_id"]] += 1
    rated = [u for u in unl if u["global_pct"] is not None]
    rarest = [ach(u) for u in sorted(rated, key=lambda u: u["global_pct"])[:6]]
    tiers = {"ultra": sum(1 for u in rated if u["global_pct"] < 5),
             "rare": sum(1 for u in rated if 5 <= u["global_pct"] < 15),
             "uncommon": sum(1 for u in rated if 15 <= u["global_pct"] < 50),
             "common": sum(1 for u in rated if u["global_pct"] >= 50)}
    # games completed (100%) whose last unlock landed this year
    completed = []
    for r in c.execute(
            "SELECT a.game_id, COUNT(*) n, COUNT(u.api) got, MAX(u.unlocked_at) last FROM achievements a "
            "LEFT JOIN unlocks u ON u.game_id=a.game_id AND lower(u.api)=lower(a.api) GROUP BY a.game_id"):
        if r["n"] and r["n"] == r["got"] and r["last"] and y0 <= r["last"] < y1 and r["game_id"] not in hidden:
            completed.append(dict(card(r["game_id"]), total=r["n"], at=r["last"]))
    ach_top = []
    for gid, n in ach_game.most_common(5):
        tot = c.execute("SELECT COUNT(*) FROM achievements WHERE game_id=?", (gid,)).fetchone()[0]
        got = c.execute("SELECT COUNT(*) FROM unlocks WHERE game_id=?", (gid,)).fetchone()[0]
        ach_top.append(dict(card(gid), year=n, total=tot, got=got))
    ach_day = Counter(dt.datetime.fromtimestamp(u["unlocked_at"]).strftime("%Y-%m-%d") for u in unl).most_common(1)

    # ---------------------------------------------------------------- persona
    personas = []
    if total:
        if night / total >= 0.30:
            personas.append(("Night Owl", "Most of your best moments happened after 10 PM."))
        if top and top[0]["share"] >= 0.30:
            personas.append(("Devotee", f"{top[0]['name']} owned {round(top[0]['share'] * 100)}% of your playtime."))
        if lens and sum(lens) / len(lens) >= 5400:
            personas.append(("Marathoner", "Your average session ran longer than 90 minutes."))
        if len(top) >= 12:
            personas.append(("Explorer", f"You jumped between {len(top)} different worlds."))
        if completed or len(unl) >= 150:
            personas.append(("Trophy Hunter", f"{len(unl)} achievements fell to you."))
        if weekend / total >= 0.45:
            personas.append(("Weekend Warrior", "Saturdays and Sundays were your arena."))
    if not personas and total:
        personas.append(("Adventurer", "Steady, curious and always coming back for more."))

    return {
        "year": year, "years": years(), "generated": time.time(),
        "tracked_since": c.execute("SELECT MIN(start) FROM sessions WHERE end>?", (y0,)).fetchone()[0],
        "total": total, "sessions": len(sessions), "days": len(day), "games": len(top),
        "new_games": sum(1 for t in top if t["new"]),
        "avg_session": sum(lens) / len(lens) if lens else 0,
        "top": top[:10], "all_games": top, "months": months, "weekday": wday, "hour": hour,
        "night_share": night / total if total else 0, "weekend_share": weekend / total if total else 0,
        "longest": longest, "busiest": busiest, "streak": streak,
        "first_game": first_game, "last_game": last_game,
        "ach": {"count": len(unl), "games": len(ach_game), "month": ach_month, "rarest": rarest, "tiers": tiers,
                "completed": completed, "top": ach_top,
                "first": ach(unl[0]) if unl else None, "last": ach(unl[-1]) if unl else None,
                "best_day": {"date": ach_day[0][0], "count": ach_day[0][1]} if ach_day else None},
        "personas": [{"name": n, "text": t} for n, t in personas[:3]],
    }


# ---------------------------------------------------------------- yearly snapshots + automatic wrap-up
import json  # noqa: E402

ARCHIVE = core.DATA / "wrapups"
STATE = ARCHIVE / "state.json"
AUTO_DAY = (12, 12)  # (month, day): the wrap-up for the running year is made on/after this date


def _state():
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _save_state(st):
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(st, indent=1), encoding="utf-8")


def snapshot_path(year):
    return ARCHIVE / f"{int(year)}.json"


def load_snapshot(year):
    try:
        return json.loads(snapshot_path(year).read_text(encoding="utf-8"))
    except Exception:
        return None


def save_snapshot(d, kind):
    """Keep a copy of a year's wrap-up so it stays the same even if games/history change later."""
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    d = dict(d, snapshot=kind, saved_at=time.time())
    tmp = snapshot_path(d["year"]).with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    tmp.replace(snapshot_path(d["year"]))
    return d


def all_years():
    ys = set(years())
    ys |= {int(p.stem) for p in ARCHIVE.glob("*.json") if p.stem.isdigit()} if ARCHIVE.exists() else set()
    return sorted(ys, reverse=True)


def get(year, img_url=default_img_url):
    """A finished year comes from its frozen snapshot; the running year is built live (and its copy refreshed)."""
    year = int(year)
    now = dt.datetime.now()
    snap = load_snapshot(year)
    if year < now.year and snap and snap.get("snapshot") == "final":
        d = snap
    else:
        d = build(year, img_url)
        if d["total"] or d["ach"]["count"]:
            d = save_snapshot(d, "final" if year < now.year else "live")
    d["years"] = all_years()
    return d


def auto(img_url=default_img_url):
    """Called by the tracker: freeze finished years, and make the running year's wrap-up on/after AUTO_DAY.
    Returns the year that just became ready (once per year), else None."""
    now = dt.datetime.now()
    st = _state()
    for y in years():
        if y < now.year:
            snap = load_snapshot(y)
            if not snap or snap.get("snapshot") != "final":
                d = build(y, img_url)
                if d["total"] or d["ach"]["count"]:
                    save_snapshot(d, "final")
                    core.log.info("wrap-up %s frozen", y)
    if (now.month, now.day) >= AUTO_DAY and now.year not in st.get("ready", []):
        d = build(now.year, img_url)
        if not (d["total"] or d["ach"]["count"]):
            return None
        save_snapshot(d, "live")
        st.setdefault("ready", []).append(now.year)
        st.setdefault("unseen", [])
        if now.year not in st["unseen"]:
            st["unseen"].append(now.year)
        _save_state(st)
        core.log.info("wrap-up %s is ready", now.year)
        return now.year
    return None


def pending():
    """A ready wrap-up the user hasn't opened yet (the app opens it by itself once)."""
    un = _state().get("unseen", [])
    return max(un) if un else None


def mark_seen(year):
    st = _state()
    if int(year) in st.get("unseen", []):
        st["unseen"].remove(int(year))
        _save_state(st)
