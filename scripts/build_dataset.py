"""Build the district-level dataset, data dictionary and metadata for the site.

    python scripts/build_dataset.py            # discover, download, build
    python scripts/build_dataset.py --raw DIR  # reuse files already in DIR

Outputs (docs/data/):
    districts.json        rows for the dashboard (one per ODE district, plus Oregon)
    oregon_districts.csv  the same table as a flat CSV
    oregon_districts_suppression.csv  why each blank is blank (suppressed, <5, >95, n/a)
    dictionary.json       variable definitions (generated from VARIABLES below)
    metadata.json         sources, release years, URLs and build time
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from dataclasses import asdict
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sources import Source, discover, download  # noqa: E402
from dictionary import DATASETS, VARIABLES  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "data"
REF = ROOT / "data" / "reference"
STATE_ID = "OR"


# ---------- helpers ----------
def num(s: pd.Series) -> pd.Series:
    """ODE suppression codes (*, --, <5.0%, >95.0%) become missing."""
    return pd.to_numeric(s.astype(str).str.replace(",", "").str.strip(), errors="coerce")


# Why a value is missing: FLAGS[column][district_key] = code shown on the site
FLAGS: dict[str, dict[str, str]] = {}


def code_of(raw) -> str | None:
    """Translate an ODE suppression marker into a short display code."""
    if raw is None or (isinstance(raw, float) and np.isnan(raw)):
        return None
    t = str(raw).replace("%", "").replace(" ", "").strip()
    if t == "*":
        return "suppressed"
    if t.startswith("<") or t.startswith(">"):
        return t[0] + t[1:].rstrip("0").rstrip(".")
    if t in ("--", "-"):
        return "n/a"
    return None


def record_flags(col: str, keys, raw, values) -> None:
    for k, r, v in zip(keys, raw, values):
        if pd.isna(v):
            c = code_of(r)
            if c:
                FLAGS.setdefault(col, {})[str(k)] = c


def pct(s: pd.Series, fraction: bool = False) -> pd.Series:
    v = num(s)
    return (v * 100 if fraction else v).round(1)


def pick(df: pd.DataFrame, id_col: str, group_col: str, value_col: str,
         groups: dict[str, str]) -> pd.DataFrame:
    """Pivot selected student groups into columns keyed by district ID."""
    d = df[df[group_col].isin(groups)].copy()
    d["col"] = d[group_col].map(groups)
    d["v"] = pct(d[value_col])
    for col, g in d.groupby("col"):
        record_flags(col, g[id_col].astype(str), g[value_col], g["v"])
    out = d.pivot_table(index=id_col, columns="col", values="v", aggfunc="first")
    out.index = out.index.astype(str)
    return out


def find_col(df: pd.DataFrame, *needles: str) -> str:
    for c in df.columns:
        if all(n.lower() in str(c).lower() for n in needles):
            return c
    raise KeyError(f"No column containing {needles}: {list(df.columns)}")


def sheet(path: str, *needles: str) -> pd.DataFrame:
    xl = pd.ExcelFile(path)
    for s in xl.sheet_names:
        if all(n.lower() in s.lower() for n in needles):
            return xl.parse(s)
    raise KeyError(f"No sheet containing {needles} in {path}: {xl.sheet_names}")


# ---------- ODE ----------
def enrollment(path: str) -> tuple[pd.DataFrame, dict]:
    xl = pd.ExcelFile(path)
    d = xl.parse([s for s in xl.sheet_names if s.lower().startswith("district")][0])
    idc = find_col(d, "district", "id")
    totals = [c for c in d.columns if "total enrollment" in str(c).lower()]
    cur, prior = totals[-1], totals[0]
    out = pd.DataFrame({
        "district_id": d[idc].astype(str),
        "district_name": d[find_col(d, "district name")],
        "county": d[find_col(d, "county")],
        "enroll_total": num(d[cur]),
        "enroll_prior": num(d[prior]),
    })
    races = {"American Indian": "aian", "Asian": "asian", "Native Hawaiian": "nhpi",
             "Black": "black", "Hispanic": "hispanic", "White": "white", "Multi-Racial": "multi"}
    for needle, short in races.items():
        col = [c for c in d.columns if "%" in str(c) and needle.lower() in str(c).lower()][0]
        out[f"pct_{short}"] = pct(d[col], fraction=True).values
    out["pct_students_of_color"] = (100 - out.pct_white).round(1)
    out = out.dropna(subset=["enroll_total"])
    # Oregon totals (sum of districts)
    state = {"enroll_total": out.enroll_total.sum(), "enroll_prior": out.enroll_prior.sum()}
    for needle, short in races.items():
        col = [c for c in d.columns if "%" not in str(c) and needle.lower() in str(c).lower()
               and str(c).startswith(cur[:7])][0]
        state[f"pct_{short}"] = round(num(d[col]).sum() / state["enroll_total"] * 100, 1)
    state["pct_students_of_color"] = round(100 - state["pct_white"], 1)
    return out, state


def attendance(path: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    d = sheet(path, "regular attenders")
    level = d["Institution Type"]
    d = d[level.isin(["District", "State"])].copy()
    d["key"] = np.where(d["Institution Type"] == "State", STATE_ID, d["District ID"].astype(str))
    ca = find_col(d, "percent chronically")
    chronic = pick(d, "key", "Student Group", ca, {
        "All Students": "chronic_abs_all", "Students with Disabilities": "chronic_abs_swd",
        "English Learner": "chronic_abs_el", "Students Experiencing Poverty": "chronic_abs_poverty",
        "Homeless": "chronic_abs_homeless", "Combined Focal Group": "chronic_abs_focal",
        "American Indian/Alaska Native": "chronic_abs_aian", "Black/African American": "chronic_abs_black",
        "Hispanic/Latino": "chronic_abs_hispanic", "White": "chronic_abs_white",
    })
    # Student-group shares: students in group / all students included in the attendance measure
    inc = find_col(d, "students included")
    d["n"] = num(d[inc])
    counts = d.pivot_table(index="key", columns="Student Group", values="n", aggfunc="first")
    groups = {"Students with Disabilities": "pct_swd", "English Learner": "pct_el",
              "Ever English Learners": "pct_ever_el", "Students Experiencing Poverty": "pct_poverty",
              "Homeless": "pct_homeless", "Migrant": "pct_migrant", "Foster Care": "pct_foster",
              "Talented and Gifted": "pct_tag", "Recent Arrivers": "pct_recent_arrivers",
              "Military Connected": "pct_military"}
    shares = pd.DataFrame(index=counts.index)
    shares["attend_n_students"] = counts["All Students"]
    for g, col in groups.items():
        if g in counts:
            shares[col] = (counts[g] / counts["All Students"] * 100).round(1)
    return chronic, shares


ASMT_GROUPS = {
    "Total Population (All Students)": "all", "Students with Disabilities (SWD)": "swd",
    "English Learners": "el", "Students Experiencing Poverty": "poverty",
    "Combined Focal": "focal",
}


def assessment(path: str, state_path: str, subject: str, extra_grades: dict[str, str]) -> pd.DataFrame:
    d = pd.ExcelFile(path)
    d = d.parse(d.sheet_names[0])
    d["key"] = d["District ID"].astype(str)
    st = pd.ExcelFile(state_path)
    st = st.parse(st.sheet_names[0])
    st["key"] = STATE_ID
    d = pd.concat([d, st])
    allg = d[d["Grade Level"] == "All Grades"]
    out = pick(allg, "key", "Student Group", "Percent Proficient",
               {g: f"{subject}_prof_{s}" for g, s in ASMT_GROUPS.items()})
    part = pick(allg, "key", "Student Group", "Participation Rate",
                {"Total Population (All Students)": f"{subject}_participation"})
    out = out.join(part, how="outer")
    for grade, col in extra_grades.items():
        g = d[d["Grade Level"] == grade]
        out = out.join(pick(g, "key", "Student Group", "Percent Proficient",
                            {"Total Population (All Students)": col}), how="outer")
    return out


def graduation(path: str) -> pd.DataFrame:
    frames = []
    for yrs, groups in (("4YR", {"All Students": "grad4_all", "Students with Disabilities": "grad4_swd",
                                 "English Learners, Anytime in High School": "grad4_el",
                                 "Students Experiencing Poverty": "grad4_poverty",
                                 "Combined Focal Group": "grad4_focal"}),
                        ("5YR", {"All Students": "complete5_all"})):
        dist = sheet(path, yrs, "district")
        dist = dist[dist["Institution Level"] == "District"].copy()
        dist["key"] = dist["District ID"].astype(str)
        state = sheet(path, yrs, "state")
        state = state[state["District Name"].astype(str).str.contains("State")].copy()
        state["key"] = STATE_ID
        needle = "four-year cohort graduation rate" if yrs == "4YR" else "five-year cohort completer rate"
        parts = []
        for f in (dist, state):  # rate column labels can differ between sheets
            rate = [c for c in f.columns if needle in str(c).lower() and "prior" not in str(c).lower()][0]
            parts.append(pick(f, "key", "Student Group", rate, groups))
        frames.append(pd.concat(parts))
    return frames[0].join(frames[1], how="outer")


def ontrack(path: str) -> pd.DataFrame:
    xl = pd.ExcelFile(path)
    d = xl.parse([s for s in xl.sheet_names if "track" in s.lower()][-1])
    d = d[d["Institution Type"].isin(["District", "State"])].copy()
    d["key"] = np.where(d["Institution Type"] == "State", STATE_ID, d["District ID"].astype(str))
    return pick(d, "key", "Student Group", find_col(d, "percent on-track"), {
        "All Students": "ontrack9_all", "Students with Disabilities": "ontrack9_swd",
        "Students Experiencing Poverty": "ontrack9_poverty"})


def mobility(path: str) -> pd.DataFrame:
    d = sheet(path, "mobility")
    d = d[d["Institution Type"].astype(str).str.lower().isin(["district", "state"])].copy()
    d["key"] = np.where(d["Institution Type"].str.lower() == "state", STATE_ID,
                        d["Institution ID"].astype(str))
    raw = d[find_col(d, "percent of mobile")]
    d["pct_mobile"] = pct(raw)
    record_flags("pct_mobile", d["key"], raw, d["pct_mobile"])
    return d.set_index("key")[["pct_mobile"]]


def discipline(path: str, enroll_prior: pd.Series) -> pd.DataFrame:
    d = sheet(path, "district")
    hdr = d.columns
    d = d.rename(columns={hdr[0]: "key"})
    d["key"] = d["key"].astype(str)
    d = d[d["key"].str.fullmatch(r"\d+")]
    out = pd.DataFrame({"key": d["key"]})
    for col, needle in (("disc_oss_n", "out-of-school"), ("disc_iss_n", "in-school"), ("disc_expulsion_n", "expulsion")):
        raw = d[find_col(d, needle)]
        out[col] = num(raw)
        record_flags(col, d["key"], raw, out[col])
    out = out.set_index("key")
    e = enroll_prior.reindex(out.index)
    out["disc_oss_per100"] = (out.disc_oss_n / e * 100).round(2)
    return out


# ---------- SVI ----------
SVI_EP = ["EP_POV150", "EP_UNEMP", "EP_HBURD", "EP_NOHSDP", "EP_UNINSUR", "EP_AGE17",
          "EP_DISABL", "EP_SNGPNT", "EP_LIMENG", "EP_MINRTY", "EP_MUNIT", "EP_MOBILE",
          "EP_CROWD", "EP_NOVEH", "EP_NOINT"]
SVI_RPL = ["RPL_THEMES", "RPL_THEME1", "RPL_THEME2", "RPL_THEME3", "RPL_THEME4"]


def svi(tract_path: str, county_path: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    t = pd.read_csv(tract_path, dtype={"FIPS": str})
    t = t.replace(-999, np.nan)
    xw = pd.read_csv(REF / "tract_district_crosswalk.csv", dtype={"NCES_LEAID": str, "TRACT_FIPS": str})
    ids = pd.read_csv(REF / "district_id_crosswalk.csv", dtype=str)
    m = xw.merge(t[["FIPS"] + SVI_RPL + SVI_EP], left_on="TRACT_FIPS", right_on="FIPS", how="left")
    m["high"] = (m.RPL_THEMES >= 0.75).astype(float).where(m.RPL_THEMES.notna())

    def wmean(g: pd.DataFrame, col: str) -> float:
        ok = g[col].notna()
        return np.average(g.loc[ok, col], weights=g.loc[ok, "pop2020"]) if ok.any() else np.nan

    rows = []
    for lea, g in m.groupby("NCES_LEAID"):
        r = {"NCES_LEAID": lea, "sd_type": g.sd_type.iloc[0], "svi_pop2020": int(g.pop2020.sum()),
             "svi_n_tracts": int(g.TRACT_FIPS.nunique()),
             "svi_pct_pop_high": round(wmean(g, "high") * 100, 1)}
        for c in SVI_RPL:
            r[c] = wmean(g, c)
        for c in SVI_EP:
            r[c] = wmean(g, c)
        rows.append(r)
    s = pd.DataFrame(rows)
    rename = {"RPL_THEMES": "svi_overall", "RPL_THEME1": "svi_theme1_ses",
              "RPL_THEME2": "svi_theme2_household", "RPL_THEME3": "svi_theme3_minority_lang",
              "RPL_THEME4": "svi_theme4_housing_transport"}
    s = s.rename(columns=rename | {c: "svi_" + c.lower() for c in SVI_EP})
    for c in rename.values():
        s[c] = s[c].round(3)
    for c in SVI_EP:
        s["svi_" + c.lower()] = s["svi_" + c.lower()].round(1)
    s["svi_district_rank_pct"] = (s.svi_overall.rank(pct=True) * 100).round(0)
    s = s.merge(ids[["NCES_LEAID", "ODE_DISTRICT_ID"]], on="NCES_LEAID", how="left")
    s["sd_type"] = s.sd_type.map({"SDUNI": "Unified", "SDELM": "Elementary", "SDSEC": "Secondary (union high)"})

    c = pd.read_csv(county_path, dtype={"FIPS": str}).replace(-999, np.nan)
    county = pd.DataFrame({"county": c.COUNTY.str.replace(" County", "", regex=False),
                           "svi_county_overall": c.RPL_THEMES.round(3)})
    return s, county


# ---------- build ----------
def build(sources: list[Source]) -> None:
    src = {s.key: s for s in sources}
    enr, state_enr = enrollment(src["enrollment"].path)
    df = enr.set_index("district_id")
    chronic, shares = attendance(src["attendance"].path)
    parts = [
        shares, chronic,
        assessment(src["ela"].path, src["ela_state"].path, "ela", {"Grade 3": "ela_prof_g3"}),
        assessment(src["math"].path, src["math_state"].path, "math", {"Grade 8": "math_prof_g8"}),
        assessment(src["science"].path, src["science_state"].path, "sci", {}),
        ontrack(src["ontrack9"].path),
        graduation(src["graduation"].path),
        mobility(src["mobility"].path),
    ]
    state_row = pd.Series(state_enr, name=STATE_ID)
    df = pd.concat([df, state_row.to_frame().T])
    df.loc[STATE_ID, ["district_name", "county"]] = ["Oregon (statewide)", "Statewide"]
    for p in parts:
        p = p[~p.index.duplicated()]
        df = df.join(p, how="left")
    df = df.join(discipline(src["discipline"].path, df["enroll_prior"]), how="left")
    st_disc = df.drop(index=STATE_ID)[["disc_oss_n", "disc_iss_n", "disc_expulsion_n"]].sum()
    for k, v in st_disc.items():
        df.loc[STATE_ID, k] = v
    df.loc[STATE_ID, "disc_oss_per100"] = round(st_disc["disc_oss_n"] / state_enr["enroll_prior"] * 100, 2)

    s, county = svi(src["svi_tract"].path, src["svi_county"].path)
    s = s.dropna(subset=["ODE_DISTRICT_ID"]).set_index("ODE_DISTRICT_ID").drop(columns="NCES_LEAID")
    ids = pd.read_csv(REF / "district_id_crosswalk.csv", dtype=str).set_index("ODE_DISTRICT_ID")
    df = df.join(s, how="left").join(ids[["NCES_LEAID"]], how="left")
    esd = df.sd_type.isna() & (df.index != STATE_ID)
    df.loc[esd, "sd_type"] = "ESD or state program (no boundary)"
    df = df.reset_index().rename(columns={"index": "district_id"})
    df = df.merge(county, on="county", how="left")
    # Oregon SVI: population-weighted across all tracts
    t = pd.read_csv(src["svi_tract"].path).replace(-999, np.nan)
    st = df.district_id == STATE_ID
    df.loc[st, "svi_pct_pop_high"] = round((t.E_TOTPOP * (t.RPL_THEMES >= 0.75)).sum()
                                           / t.E_TOTPOP[t.RPL_THEMES.notna()].sum() * 100, 1)
    for c in SVI_EP:
        ok = t[c].notna()
        df.loc[st, "svi_" + c.lower()] = round(np.average(t.loc[ok, c], weights=t.loc[ok, "E_TOTPOP"]), 1)

    cols = [v["name"] for v in VARIABLES]
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise SystemExit(f"Columns missing from build: {missing}")
    df = df[cols]
    df = pd.concat([df[df.district_id == STATE_ID],
                    df[df.district_id != STATE_ID].sort_values("district_name")])
    for c in ["enroll_total", "enroll_prior", "attend_n_students", "disc_oss_n", "disc_iss_n",
              "disc_expulsion_n", "svi_pop2020", "svi_n_tracts", "NCES_LEAID"]:
        df[c] = pd.to_numeric(df[c]).astype("Int64")

    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / "oregon_districts.csv", index=False)
    records = json.loads(df.to_json(orient="records"))
    for r in records:
        f = {c: FLAGS[c][str(r["district_id"])] for c in cols
             if c in FLAGS and r.get(c) is None and str(r["district_id"]) in FLAGS[c]}
        if f:
            r["_f"] = f
    # Long-format file of why values are missing, for analysts
    pd.DataFrame([{"district_id": r["district_id"], "variable": c, "code": v}
                  for r in records for c, v in r.get("_f", {}).items()]
                 ).to_csv(OUT / "oregon_districts_suppression.csv", index=False)
    (OUT / "districts.json").write_text(json.dumps(records, separators=(",", ":")))

    years = {s.key: s.school_year for s in sources}
    dictionary = []
    for v in VARIABLES:
        v = dict(v)
        ds = DATASETS[v["dataset"]]
        v["year"] = years.get(ds.get("year_key", ""), ds.get("year", ""))
        v["source"] = ds["title"]
        dictionary.append(v)
    (OUT / "dictionary.json").write_text(json.dumps(dictionary, indent=1))
    meta = {
        "built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "n_districts": int((df.district_id != STATE_ID).sum()),
        "sources": [asdict(s) | {"path": None} for s in sources],
        "datasets": [{"id": k} | {kk: vv for kk, vv in d.items()} | {"year": years.get(d.get("year_key", ""), d.get("year", ""))}
                     for k, d in DATASETS.items()],
    }
    (OUT / "metadata.json").write_text(json.dumps(meta, indent=1))
    n_svi = df.svi_overall.notna().sum()
    print(f"Built {meta['n_districts']} districts; SVI linked for {n_svi - 0}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", help="Reuse downloaded files in this folder (skips download)")
    ap.add_argument("--rawdir", default="/tmp/access-raw")
    args = ap.parse_args()
    sources = discover()
    if args.raw:
        for s in sources:
            s.path = str(next(Path(args.raw).glob(f"{s.key}.*")))
    else:
        download(sources, Path(args.rawdir))
    build(sources)


if __name__ == "__main__":
    main()
